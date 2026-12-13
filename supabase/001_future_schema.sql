-- Future Supabase schema. Access stays closed until the authenticated API is implemented.
begin;

create type public.br_member_status as enum ('pending', 'approved', 'disabled');
create type public.br_game_kind as enum ('nfl', 'trivia');
create type public.br_prediction as enum (
  'pass', 'run', 'first_down', 'touchdown', 'sack', 'interception',
  'fumble', 'field_goal', 'punt', 'incomplete_pass'
);

create table public.br_members (
  id uuid primary key references auth.users(id),
  name text not null check (char_length(trim(name)) between 1 and 30),
  is_owner boolean not null default false,
  status public.br_member_status not null default 'pending',
  check (not is_owner or status = 'approved')
);
create unique index br_one_owner on public.br_members (is_owner) where is_owner;

create table public.br_invites (
  token_hash bytea primary key,
  created_by uuid not null references public.br_members(id),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  revoked_at timestamptz,
  used_by uuid references public.br_members(id),
  used_at timestamptz,
  check ((used_by is null) = (used_at is null))
);

create table public.br_games (
  id uuid primary key default gen_random_uuid(),
  kind public.br_game_kind not null,
  title text not null,
  configuration jsonb not null default '{}',
  started_by uuid not null references public.br_members(id),
  started_at timestamptz not null default now(),
  ended_at timestamptz,
  final_standings jsonb,
  check ((ended_at is null) = (final_standings is null))
);
create unique index br_one_active_game on public.br_games ((true)) where ended_at is null;

create table public.br_players (
  game_id uuid not null references public.br_games(id),
  member_id uuid not null references public.br_members(id),
  primary key (game_id, member_id)
);

create table public.br_plays (
  game_id uuid not null references public.br_games(id),
  number integer not null check (number > 0),
  locked_at timestamptz,
  outcomes public.br_prediction[],
  confirmed_at timestamptz,
  primary key (game_id, number),
  check ((confirmed_at is null) = (outcomes is null)),
  check (confirmed_at is null or (locked_at is not null and confirmed_at >= locked_at))
);

create table public.br_challenges (
  id uuid primary key default gen_random_uuid(),
  game_id uuid not null,
  play_number integer not null,
  author_id uuid not null,
  prediction public.br_prediction not null,
  capacity smallint not null check (capacity > 0),
  expires_at timestamptz not null,
  unique (id, game_id),
  foreign key (game_id, play_number) references public.br_plays(game_id, number),
  foreign key (game_id, author_id) references public.br_players(game_id, member_id)
);

create table public.br_acceptances (
  challenge_id uuid not null,
  game_id uuid not null,
  member_id uuid not null,
  accepted_at timestamptz not null default now(),
  primary key (challenge_id, member_id),
  foreign key (challenge_id, game_id) references public.br_challenges(id, game_id),
  foreign key (game_id, member_id) references public.br_players(game_id, member_id)
);

create table public.br_trivia_rounds (
  game_id uuid not null references public.br_games(id),
  number integer not null check (number > 0),
  prompt text not null,
  choices jsonb not null,
  ends_at timestamptz not null,
  closed_at timestamptz,
  revealed_answer smallint,
  primary key (game_id, number),
  check ((closed_at is null) = (revealed_answer is null))
);

create table public.br_trivia_answers (
  game_id uuid not null,
  round_number integer not null,
  member_id uuid not null,
  choice smallint not null check (choice >= 0),
  primary key (game_id, round_number, member_id),
  foreign key (game_id, round_number) references public.br_trivia_rounds(game_id, number),
  foreign key (game_id, member_id) references public.br_players(game_id, member_id)
);

create table public.br_score_corrections (
  id bigint generated always as identity primary key,
  game_id uuid not null,
  member_id uuid not null,
  opponent_id uuid,
  author_id uuid not null references public.br_members(id),
  wins_delta integer not null,
  losses_delta integer not null,
  reason text not null,
  created_at timestamptz not null default now(),
  check (opponent_id is null or member_id <> opponent_id),
  check (wins_delta <> 0 or losses_delta <> 0),
  foreign key (game_id, member_id) references public.br_players(game_id, member_id),
  foreign key (game_id, opponent_id) references public.br_players(game_id, member_id)
);

create table public.br_notifications (
  id bigint generated always as identity primary key,
  recipient_id uuid not null references public.br_members(id),
  game_id uuid references public.br_games(id),
  title text not null,
  message text not null,
  created_at timestamptz not null default now(),
  read_at timestamptz
);
create index br_notifications_recipient on public.br_notifications (recipient_id, created_at desc);

alter table public.br_members enable row level security;
alter table public.br_invites enable row level security;
alter table public.br_games enable row level security;
alter table public.br_players enable row level security;
alter table public.br_plays enable row level security;
alter table public.br_challenges enable row level security;
alter table public.br_acceptances enable row level security;
alter table public.br_trivia_rounds enable row level security;
alter table public.br_trivia_answers enable row level security;
alter table public.br_score_corrections enable row level security;
alter table public.br_notifications enable row level security;

revoke all on public.br_members, public.br_invites, public.br_games, public.br_players, public.br_plays,
  public.br_challenges, public.br_acceptances, public.br_trivia_rounds, public.br_trivia_answers,
  public.br_score_corrections, public.br_notifications from anon, authenticated;

commit;
