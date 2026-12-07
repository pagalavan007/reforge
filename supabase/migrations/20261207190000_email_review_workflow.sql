-- Email review metadata for Set 8C. Draft ownership remains enforced by the existing RLS policies.
alter table public.outreach_emails
  add column if not exists ready_for_review_at timestamptz,
  add column if not exists approved_at timestamptz,
  add column if not exists personalization_evidence jsonb not null default '[]'::jsonb,
  add column if not exists review_checklist jsonb not null default '{}'::jsonb;

alter table public.outreach_emails
  add constraint outreach_emails_evidence_array
  check (jsonb_typeof(personalization_evidence) = 'array');

comment on column public.outreach_emails.personalization_evidence is
  'Source details supplied to the user for generated personalization; never a verification of manually written claims.';

create or replace function public.rf_validate_outreach_email_workflow()
returns trigger language plpgsql security invoker set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    if new.status <> 'draft' then raise exception 'New emails must begin as Draft'; end if;
    new.ready_for_review_at := null;
    new.approved_at := null;
  else
    if not (new.status = old.status
      or (old.status = 'draft' and new.status = 'ready_for_review')
      or (old.status = 'ready_for_review' and new.status in ('draft', 'approved'))
      or (old.status = 'approved' and new.status = 'draft')) then
      raise exception 'Invalid email status transition';
    end if;
    if old.status = 'approved' and new.status <> 'draft'
      and (new.recipient_email, new.subject, new.body, new.founder_id, new.startup_id, new.founder_name, new.founder_role, new.startup_name, new.startup_industry)
        is distinct from
          (old.recipient_email, old.subject, old.body, old.founder_id, old.startup_id, old.founder_name, old.founder_role, old.startup_name, old.startup_industry) then
      raise exception 'Return approved emails to Draft before editing';
    end if;
    new.updated_at := now();
    new.ready_for_review_at := case when new.status = 'ready_for_review' then
      case when old.status = 'ready_for_review' then old.ready_for_review_at else now() end else null end;
    new.approved_at := case when new.status = 'approved' then
      case when old.status = 'approved' then old.approved_at else now() end else null end;
  end if;
  if new.status in ('ready_for_review', 'approved') and
    (btrim(new.recipient_email) = '' or new.recipient_email !~* '^[^\s@]+@[^\s@]+\.[^\s@]{2,}$' or btrim(new.subject) = '' or btrim(new.body) = '') then
    raise exception 'Recipient, subject and message are required for review';
  end if;
  if new.status = 'approved' and (
    coalesce((new.review_checklist->>'recipient')::boolean, false) is not true or
    coalesce((new.review_checklist->>'facts')::boolean, false) is not true or
    coalesce((new.review_checklist->>'reviewed')::boolean, false) is not true
  ) then raise exception 'Complete the review checklist before approval'; end if;
  return new;
end;
$$;

drop trigger if exists rf_outreach_emails_workflow on public.outreach_emails;
create trigger rf_outreach_emails_workflow
before insert or update on public.outreach_emails
for each row execute function public.rf_validate_outreach_email_workflow();
