<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.
<!-- LOVABLE:END -->

- Inbox imports use message identity rather than subject-only deduplication, so repeated replies are retained.
- Mail threads group normalized subjects per linked client (otherwise correspondent) and Message-ID references; received and sent messages remain separate rows so history and attachments are preserved.
- All SMTP sends record a private MIME copy and append it to the discovered IMAP Sent folder; pending copies retry by Message-ID without resending through SMTP.
- Mail attachment bytes stay in private resources storage and are exposed only through staff-authorized signed links.
- Incoming-email CRM linkage runs in a database trigger shared by IMAP, manual entry and webhook ingestion, so prospect creation is atomic and consistent.
- Site content blocks require explicit publication for visitor reads; the existing CMS save action publishes blocks to preserve its publish-on-save behavior.
- Direct site-assets storage reads are staff-scoped; intentionally public website image delivery remains a separate public interface.
- Email deletion uses exact Message-ID matching and IMAP MOVE to Trash before recording a local tombstone; never expunge or erase originals permanently, and retain tombstones to prevent reimport.
- Inbox client shortcuts reuse a linked or email-matched client and prefill creation otherwise; retain the created ID when linking fails so retries do not duplicate clients.
- Client deletion uses one shared confirmation control in CRM and client details; messages use ON DELETE SET NULL to preserve exchanges alongside projects and invoices.
- Invoice reminders use shared tested eligibility rules, resolve settings by the invoice creator (legacy creatorless imports require a single configuration), and persist send history only while the invoice status is unchanged, so delays are respected without reopening settled invoices.
- Push delivery for notifications is event-driven: an insert trigger on notifications calls the badge-sync hook, which claims rows via pushed_at before sending; code that pushes directly must set pushed_at on insert. Never add minute-level polling crons, since they keep the database awake.
