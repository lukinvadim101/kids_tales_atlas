# Optional future translation pilot

This is an unimplemented proposal from the original deployment plan. Recheck provider availability, pricing and permissions before use.

## Translate online before publishing

Pilot [gpt-oss-20b on Cloudflare Workers AI](https://developers.cloudflare.com/workers-ai/models/gpt-oss-20b/) for approved text. The [open weights use Apache 2.0](https://huggingface.co/openai/gpt-oss-20b). [Workers Free includes 10,000 Neurons per day](https://developers.cloudflare.com/workers-ai/platform/pricing/), shared across the account and reset at 00:00 UTC. Stay on Free with no paid fallback. Recheck availability and pricing before rollout.

- Run a separate maintainer job with a scoped API token in a secret store. Send only approved strings and opaque IDs. Never send searches, browser identifiers, bookmarks, edits or scans. Keep UI strings in reviewed language files.
- Start with Russian and English, matching server/catalog-labels.mjs. Batch up to eight records using its prompt as a starting point. Preserve original creator credits. Validate exact keys, nonempty values and script. Render output as text. Cache by source ID, input hash, locale, model and prompt version. Keep human corrections authoritative.
- Pilot 40 varied titles from both sources including non-Latin scripts. Review names and meaning with fluent readers. Measure actual Neurons per accepted batch. Estimate days by dividing remaining batches by observed batches per day, rounding up. Save progress after each batch. Pause on quota errors and resume after reset. Publish originals when labels are missing or rejected.
- Keep provider calls outside the public build. Readers never spend inference quota. Retain local Ollama as an optional maintainer fallback for permitted material.

### Full-book translation pilot

Choose one edition with documented permission for all intended uses. Prefer supplied text. For scans, run local Tesseract and review transcription before sending approved text online. The proposed text model cannot replace the image calls in server/scan-translation.mjs. Keep local vision or manual transcription for difficult pages. Separate text inference from vision in server/infer.mjs.

Reuse server/literary-page.mjs for ordered page drafts, name consistency and revision. Budget for multiple calls per page. Test dialogue, verse, page breaks, blank illustrations and right-to-left text. Have a fluent reviewer check the entire pilot against the original before release. Label machine-assisted translations, credit the source and publish only approved files. If permission or review is missing, retain the source link alone.
