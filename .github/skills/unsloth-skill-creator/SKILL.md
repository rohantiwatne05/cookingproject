---
name: unsloth-skill-creator
description: Create focused, reusable Copilot skills for this RasoiGo workspace
argument-hint: "[skill purpose or workflow]"
user-invocable: true
---

# Create a RasoiGo workspace skill

Use this skill when the user asks to create or refine a reusable Copilot skill
for this repository.

1. Identify the specific workflow the skill should handle and when it should
   activate. Ask only for details that materially change its scope.
2. Read nearby skills under `.github/skills/` and relevant project guidance to
   follow existing conventions and avoid duplicating a skill.
3. Use a short lowercase kebab-case folder and `name`. Write a precise
   description, useful argument hint, and invocation setting in the YAML
   frontmatter.
4. Put the complete instructions in that folder's `SKILL.md`. Keep them
   actionable, ordered, and specific to the repository. Include constraints
   and a clear completion or verification step.
5. Do not include credentials, private customer data, or machine-specific
   paths. Do not refer to unavailable tools such as Unsloth Studio's
   `create_skill`; create or edit the requested workspace file directly.
6. Verify the frontmatter, path, and skill name match. For documentation-only
   changes, skip builds unless the repository has documentation checks.

Do not install Unsloth or add application dependencies unless the user
separately asks for an Unsloth runtime or application integration.

Adapted from Unsloth's bundled
[skill-creator workflow](https://github.com/unslothai/unsloth/blob/main/studio/backend/core/inference/bundled_skills/skill-creator/SKILL.md)
under the [Apache-2.0 license](https://github.com/unslothai/unsloth/blob/main/LICENSE).
