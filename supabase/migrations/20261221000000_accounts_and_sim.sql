-- NinjaPro accounts: one profile per Supabase Auth user, plus their simulated trading account.
-- Run this once in the Supabase dashboard (SQL Editor) or with `supabase db push`.

-- ---- Profiles ---------------------------------------------------------------

create table public.profiles (
  id            uuid primary key references auth.users (id) on delete cascade,
  name          text not null default '' check (char_length(name) <= 100),
  avatar        text check (char_length(avatar) <= 64),        -- chosen cartoon preset id
  picture       text check (char_length(picture) <= 2048),     -- Google profile photo URL
  onboarded     boolean not null default false,
  experience    text check (experience in ('new', 'some', 'active')),
  starting_cash integer not null default 100000 check (starting_cash between 1000 and 10000000),
  prefs         jsonb not null default '{"confirmOrders": false}'::jsonb,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

alter table public.profiles enable row level security;

create policy "Read own profile" on public.profiles
  for select to authenticated using ((select auth.uid()) = id);
create policy "Create own profile" on public.profiles
  for insert to authenticated with check ((select auth.uid()) = id);
create policy "Update own profile" on public.profiles
  for update to authenticated using ((select auth.uid()) = id) with check ((select auth.uid()) = id);

-- ---- Sim accounts -------------------------------------------------------------
-- The whole sim state (cash, positions, orders, executions) as one JSON document per user.

create table public.sim_accounts (
  user_id    uuid primary key references auth.users (id) on delete cascade,
  state      jsonb not null check (octet_length(state::text) < 2000000),
  updated_at timestamptz not null default now()
);

alter table public.sim_accounts enable row level security;

create policy "Read own sim account" on public.sim_accounts
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "Create own sim account" on public.sim_accounts
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "Update own sim account" on public.sim_accounts
  for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

-- ---- updated_at -----------------------------------------------------------------

create function public.touch_updated_at() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end $$;

create trigger profiles_touch before update on public.profiles
  for each row execute function public.touch_updated_at();
create trigger sim_accounts_touch before update on public.sim_accounts
  for each row execute function public.touch_updated_at();

-- ---- New user -> profile ----------------------------------------------------------
-- Email sign-ups pass { name } as metadata; Google sign-ins carry full_name and avatar_url.

create function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, name, picture)
  values (
    new.id,
    left(coalesce(
      nullif(trim(new.raw_user_meta_data ->> 'name'), ''),
      nullif(trim(new.raw_user_meta_data ->> 'full_name'), ''),
      split_part(new.email, '@', 1)
    ), 100),
    new.raw_user_meta_data ->> 'avatar_url'
  )
  on conflict (id) do nothing;
  return new;
end $$;

create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---- Delete account ------------------------------------------------------------------
-- Lets a signed-in user delete their own auth user; profile and sim account cascade.

create function public.delete_my_account() returns void
language sql security definer set search_path = '' as $$
  delete from auth.users where id = auth.uid();
$$;

revoke execute on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;
