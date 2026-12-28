-- نفّذ كامل هذا الملف في Supabase > SQL Editor.
-- لا تضع Service Role Key في المتصفح. استخدم anon/publishable key فقط.

create table if not exists public.habits (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 70),
  created_at timestamptz not null default now(),
  active boolean not null default true
);

create table if not exists public.habit_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  habit_id uuid not null references public.habits(id) on delete cascade,
  log_date date not null,
  completed boolean not null default true,
  created_at timestamptz not null default now(),
  unique (user_id, habit_id, log_date)
);

create table if not exists public.transactions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  tx_type text not null check (tx_type in ('income','expense')),
  amount numeric(12,2) not null check (amount > 0),
  category text not null,
  tx_date date not null,
  note text,
  created_at timestamptz not null default now()
);

alter table public.habits enable row level security;
alter table public.habit_logs enable row level security;
alter table public.transactions enable row level security;

create policy "Users manage their own habits" on public.habits
for all to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);

create policy "Users manage their own habit logs" on public.habit_logs
for all to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);

create policy "Users manage their own transactions" on public.transactions
for all to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);

create index if not exists habits_user_idx on public.habits(user_id);
create index if not exists habit_logs_user_date_idx on public.habit_logs(user_id, log_date);
create index if not exists transactions_user_date_idx on public.transactions(user_id, tx_date desc);

-- تأكيد صلاحيات المستخدم المسجل للعادات والسجلات والعمليات.
-- سياسات RLS أعلاه تقيّد هذه الصلاحيات ببيانات صاحب الحساب فقط.
grant select, insert, update, delete on public.habits to authenticated;
grant select, insert, update, delete on public.habit_logs to authenticated;
grant select, insert, update, delete on public.transactions to authenticated;
