import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";
import { createClient } from "@supabase/supabase-js";

const container = process.env.RASOIGO_DISPOSABLE_DB_CONTAINER;
const workdir = process.env.RASOIGO_DOCUMENT_TEST_WORKDIR;

function database(sql) {
  const result = spawnSync(
    "docker",
    [
      "exec",
      "-i",
      container,
      "psql",
      "-X",
      "-U",
      "supabase_admin",
      "-d",
      "postgres",
      "-At",
      "-v",
      "ON_ERROR_STOP=1",
      "-c",
      sql,
    ],
    { encoding: "utf8" },
  );
  assert.equal(result.status, 0, result.stderr);
  return result.stdout.trim();
}

test("authenticated storage and document reviews enforce ownership", async () => {
  assert.match(
    container ?? "",
    /^supabase_db_rasoigo_documents_[a-zA-Z0-9_-]+$/,
  );
  assert.ok(workdir, "An isolated Supabase workdir is required");
  const config = readFileSync(join(workdir, "supabase/config.toml"), "utf8");
  assert.equal(
    config.match(/^project_id\s*=\s*"([^"]+)"/m)?.[1],
    container.slice("supabase_db_".length),
  );
  const apiPort = config.match(/\[api\][\s\S]*?\nport\s*=\s*(\d+)/)?.[1];
  assert.ok(apiPort, "The isolated API port is missing");
  assert.equal(
    database("select current_setting('rasoigo.disposable_test', true)"),
    "phase2b-documents",
  );
  const status = spawnSync(
    "pnpm",
    ["exec", "supabase", "status", "--workdir", workdir, "-o", "env"],
    {
      encoding: "utf8",
    },
  );
  assert.equal(
    status.status,
    0,
    "Isolated Supabase configuration is unavailable",
  );
  const value = (name) => {
    const line = status.stdout
      .split("\n")
      .find((item) => item.startsWith(`${name}=`));
    assert.ok(line, `Missing ${name}`);
    return line.slice(name.length + 1).replace(/^"|"$/g, "");
  };
  const url = value("API_URL");
  assert.match(url, /^http:\/\/127\.0\.0\.1:\d+$/);
  assert.equal(new URL(url).port, apiPort);
  const anonKey = value("ANON_KEY");
  const admin = createClient(url, value("SERVICE_ROLE_KEY"), {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const ids = [];
  let objectPath;
  try {
    const password = `A-${randomUUID()}-z`;
    const users = [];
    for (const role of ["cook", "other", "reviewer"]) {
      const email = `documents-${role}-${randomUUID()}@example.test`;
      const result = await admin.auth.admin.createUser({
        email,
        password,
        email_confirm: true,
      });
      assert.ifError(result.error);
      ids.push(result.data.user.id);
      users.push({ email, id: result.data.user.id });
    }
    const [cook, other, reviewer] = users;
    const profile = await admin.from("cook_profiles").insert({
      id: cook.id,
      display_name: "Document Test Cook",
      supported_cuisines: ["North Indian"],
      service_postal_codes: ["455555"],
      available_weekdays: [1, 2, 3, 4, 5, 6, 7],
      available_from: "08:00",
      available_to: "12:00",
      is_active: true,
    });
    assert.ifError(profile.error);
    const cookClient = createClient(url, anonKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const otherClient = createClient(url, anonKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    assert.ifError(
      (
        await cookClient.auth.signInWithPassword({
          email: cook.email,
          password,
        })
      ).error,
    );
    assert.ifError(
      (
        await otherClient.auth.signInWithPassword({
          email: other.email,
          password,
        })
      ).error,
    );
    objectPath = `${cook.id}/${randomUUID()}`;
    const upload = await cookClient.storage
      .from("cook-documents")
      .upload(objectPath, Buffer.from("%PDF-test"), {
        contentType: "application/pdf",
        upsert: false,
      });
    assert.ifError(upload.error);
    const submission = await cookClient.rpc("submit_cook_document", {
      p_kind: "identity",
      p_object_path: objectPath,
    });
    assert.ifError(submission.error);
    assert.ok(
      (await otherClient.storage.from("cook-documents").download(objectPath))
        .error,
    );
    assert.ok(
      (
        await cookClient.rpc("review_cook_document", {
          p_document_id: submission.data,
          p_reviewer_id: cook.id,
          p_decision: "approved",
        })
      ).error,
    );
    assert.ok(
      (
        await admin.rpc("review_cook_document", {
          p_document_id: submission.data,
          p_reviewer_id: cook.id,
          p_decision: "approved",
        })
      ).error,
    );
    const review = await admin.rpc("review_cook_document", {
      p_document_id: submission.data,
      p_reviewer_id: reviewer.id,
      p_decision: "approved",
    });
    assert.ifError(review.error);
    await cookClient.storage.from("cook-documents").remove([objectPath]);
    assert.ifError(
      (await cookClient.storage.from("cook-documents").download(objectPath))
        .error,
    );
  } finally {
    if (objectPath) {
      const deleted = await admin.storage
        .from("cook-documents")
        .remove([objectPath]);
      assert.ifError(deleted.error);
    }
    if (ids.length) {
      assert.ok(ids.every((id) => /^[0-9a-f-]{36}$/.test(id)));
      const list = ids.map((id) => `'${id}'`).join(",");
      database(
        `delete from public.cook_document_audit where actor_id in (${list}) or document_id in (select id from public.cook_documents where cook_id in (${list})); delete from public.cook_documents where cook_id in (${list}); delete from public.cook_profiles where id in (${list}); delete from auth.users where id in (${list});`,
      );
    }
  }
});
