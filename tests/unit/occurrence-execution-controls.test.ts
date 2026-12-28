import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));
vi.mock("@/app/actions/occurrence-execution", () => ({
  acceptCookOccurrence: vi.fn(),
  transitionAdminOccurrence: vi.fn(),
  transitionCookOccurrence: vi.fn(),
  transitionCustomerOccurrence: vi.fn(),
}));

import { OccurrenceExecutionControls } from "@/components/portals/occurrence-execution-controls";

const base = {
  occurrenceId: "occurrence-1",
  occurrenceStatus: "scheduled",
  executionStatus: null,
};

describe("occurrence execution controls", () => {
  it("only offers arrival, start and completion in their correct states", () => {
    const render = (
      executionStatus: "arrived" | "verified" | "in_progress" | null,
    ) =>
      renderToStaticMarkup(
        createElement(OccurrenceExecutionControls, {
          ...base,
          role: "cook",
          executionStatus,
          canArrive: true,
          canStart: true,
        }),
      );
    expect(render(null)).toContain("Mark arrived");
    expect(render("arrived")).not.toContain("Start service");
    expect(render("verified")).toContain("Start service");
    expect(render("in_progress")).toContain("Complete service");
    expect(render("in_progress")).not.toContain("Verify cook arrival");
  });

  it("offers verification only to an eligible customer after arrival", () => {
    const render = (canVerify: boolean) =>
      renderToStaticMarkup(
        createElement(OccurrenceExecutionControls, {
          ...base,
          role: "customer",
          executionStatus: "arrived",
          canVerify,
        }),
      );
    expect(render(true)).toContain("Verify cook arrival");
    expect(render(false)).not.toContain("Verify cook arrival");
  });

  it("shows terms and requires acceptance before arrival", () => {
    const markup = renderToStaticMarkup(
      createElement(OccurrenceExecutionControls, {
        ...base,
        role: "cook",
        canArrive: true,
        assignmentAccepted: false,
        offeredPolicyVersion: "1.0",
        offeredCookBasisPoints: 7000,
      }),
    );
    expect(markup).toContain("70%");
    expect(markup).toContain("Accept assignment");
    expect(markup).not.toContain("Mark arrived");
  });

  it("requires a review step for admin cancellation and hides ambiguous history", () => {
    const render = (executionStatus: "exception" | null, needsReview = false) =>
      renderToStaticMarkup(
        createElement(OccurrenceExecutionControls, {
          ...base,
          role: "admin",
          executionStatus,
          needsReview,
        }),
      );
    expect(render(null)).toContain("Flag for review");
    expect(render(null)).not.toContain(">Cancel visit<");
    expect(render("exception")).toContain("Cancel visit");
    expect(render("exception")).toContain("Resume visit");
    expect(render(null, true)).toContain("Visit history needs admin review");
    expect(render(null, true)).not.toContain("Flag for review");
  });
});
