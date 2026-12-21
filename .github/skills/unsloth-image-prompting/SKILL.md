---
name: unsloth-image-prompting
description: Write clear prompts for image or video generation with Unsloth models
argument-hint: "[image or video concept]"
user-invocable: true
---

# Prompt images and video for Unsloth

Use this skill when the user asks to write or improve a prompt for an image or
video model they use with Unsloth.

1. Preserve the user's intent and exact requested details. Ask only when a
   missing choice would materially change the result.
2. Start with the subject and the attributes that must remain consistent.
3. Describe the setting, time, and atmosphere, then the visual medium or style,
   lighting, mood, framing, and camera angle.
4. For video, describe the subject's action and camera movement. For repeated
   shots, restate stable subject details consistently.
5. Put exact text that must appear in the image in quotation marks. Do not add
   people, brands, or text the user did not request.
6. Follow any model-specific prompting guidance supplied by Unsloth Studio
   tools over these general steps.
7. Return the ready-to-use prompt without extra process notes unless the user
   asks for explanation.

This Copilot workspace does not provide Unsloth Studio's `generate_image` or
`generate_video` tools. Write prompts for the user to run in Unsloth; never
claim an image or video was generated here. Do not add Unsloth dependencies to
the RasoiGo website for prompt-writing tasks.

For RasoiGo assets, keep the existing warm, appetizing, trustworthy brand
direction. Do not imitate a specific living artist or copy another brand's
distinctive artwork.

Adapted from Unsloth's bundled
[image-prompting workflow](https://github.com/unslothai/unsloth/blob/main/studio/backend/core/inference/bundled_skills/image-prompting/SKILL.md)
under the [Apache-2.0 license](https://github.com/unslothai/unsloth/blob/main/LICENSE).
