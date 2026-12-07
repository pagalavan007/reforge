# Set 5C: local resume extraction and review

Resume files are checked and parsed in the browser with Mozilla PDF.js (PDF) and Mammoth (DOCX). The extracted text stays on the user's device; only values the user explicitly approves are copied into the onboarding profile and then saved by the existing Set 5B profile-save flow.

## Profile database update

Apply `supabase/migrations/20261207130000_resume_processing_profile_fields.sql` after the Set 5B migration. It adds contact email, phone, projects, and work-experience fields plus constraints and authenticated-user column grants. Until it is applied, the updated profile query cannot load successfully.

## Extraction behavior

- PDF text and DOCX paragraph text are read locally. PDF files with no readable text (including image-only scans) fail clearly; OCR is not included.
- Corrupt, password-protected, unsupported, and nearly empty files produce an actionable error. The user can retry extraction or explicitly continue without suggestions.
- Suggestions are heuristic, not an AI parser. Name/contact patterns, explicit education and section headings, common technical skills, project/role list items, and explicit interest sections are detected conservatively. Missing items stay blank.
- The review panel starts with no suggestions approved. Each value can be edited and approved individually. Existing scalar values cannot be replaced by extraction; list suggestions are additions. The Profile step remains editable, and Supabase writes only happen through the existing Continue/Finish actions.
- Extraction errors shown to the user do not include library diagnostics, resume text, or paths. No resume content or credentials are logged.

## Verification

Run `npm run test:resume`, `npm run lint`, and `npm run build`. The tests use generated local PDF/DOCX fixtures and cover text extraction, corrupt and empty PDFs, missing information, and explicit approval/non-overwrite behavior. Live Supabase migration application and authenticated profile writes must be verified in the configured Supabase project.
