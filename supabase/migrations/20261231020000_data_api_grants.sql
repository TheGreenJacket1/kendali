grant usage on schema public to anon, authenticated, service_role;

grant select, insert, update, delete on
  public.organizations, public.organization_members, public.members,
  public.activities, public.activity_members, public.tasks,
  public.activity_logs, public.activity_shares
to authenticated, service_role;

grant execute on function public.is_org_member(uuid), public.has_org_role(uuid, text[])
to authenticated;

notify pgrst, 'reload schema';