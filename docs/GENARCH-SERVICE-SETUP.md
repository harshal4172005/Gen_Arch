# Generate real room designs: owner setup

## Required external service

One GenArch-owned Gemini API key from Google AI Studio: https://aistudio.google.com/apikey . Its project must have billing and image-generation/model access enabled. The default model is `gemini-2.5-flash-image`; the model is configurable. Check model availability in your own project when enabling generation.

This new direct generation service does **not** need Google sign-in, PostgreSQL, S3, Supabase, OpenAI or inherited provider accounts. It stores bounded jobs and JPEG results privately under the GenArch server directory. The older database-backed API is still disabled and is a separate integration.

## Private configuration

On the Oracle host, run `python3 /home/ubuntu/genarch/deploy/configure-backend.py` interactively. It asks for the Gemini key without echoing it, the image model, and explicit permission to enable paid generation. Configuration is saved with owner-only file permissions in the GenArch secrets directory, outside Git. Do not paste keys into chat or frontend variables. Changes are read on each request; no application restart is required.

The setup already generates an internal session secret. The owner only needs to supply their Gemini key, choose a model and enable generation. The default global budget is 10 generation attempts per day, with 3 attempts per IP per hour and one active provider call at a time. Adjust the private `dailyLimit` only after reviewing provider billing. Image-generation failures are not automatically retried.

## Customer flow

Open a sample or uploaded room in the main editor, apply any quick edits, select **Create AI design**, describe changes and explicitly consent to sending the displayed image to Gemini. A private job is created; the panel polls for its result and provides a download. The result is an AI concept, not a dimensionally verified renovation drawing. Keep a downloaded copy. Result access expires after 24 hours and expired files are cleaned periodically. The original upload is normalized in memory and is not stored by this service.

Signed, HttpOnly, same-site cookies protect job ownership. Another browser cannot retrieve a result using only its job ID. Source images are restricted to decoded raster files, normalized before the provider call, with bounded input/output sizes. No provider error bodies or key values are exposed to customers.

## Development lab

The lab is hidden from the main navigation and protected at the server for `/development`, `/development/*`, `/redesign` and `/architecture`, plus client session verification against stale/offline shells. The owner's requested password is stored as a salted scrypt hash, never in the frontend. The lab credential is independent of generation/session secrets and does not grant access to backend configuration or keys. Login attempts are rate-limited. Production account management and high-volume multi-tenant billing remain future scaling work.

## Validation

`node tests/backend.mjs` uses a mock Gemini response with a real raster fixture; it makes no paid request. It validates lab access, consent, same-origin submission, ownership isolation, output image normalization, job status and disabled-service behavior. Real provider/account permissions can only be verified after the owner adds their own key. Do one deliberate real generation before inviting customers.

Lab sessions expire after 30 minutes and are invalidated on backend restart or password changes. Lock lab explicitly revokes the current session. A one-time service-worker migration refreshes old tabs, and subsequent page navigation uses the network first so an old cached menu cannot keep exposing the lab entry.
