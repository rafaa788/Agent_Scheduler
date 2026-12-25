-- Jalankan sekali di Supabase: SQL Editor > New query > Run

create table settings (id int primary key default 1 check (id = 1), version int not null default 1, plan_start date not null default current_date);
create table lines (id text primary key, name text not null, capacity int not null check (capacity >= 0), overtime int not null check (overtime >= 0), down_days int not null default 0 check (down_days between 0 and 30));
create table material (id int primary key default 1 check (id = 1), name text not null, stock int not null, inbound_qty int not null, inbound_day int not null, expedite_day int not null);
create table orders (code text primary key, customer text not null, qty int not null check (qty > 0), due_day int not null check (due_day > 0), locked boolean not null default false);
create table allocations (id bigint generated always as identity primary key, order_code text not null references orders(code), line_id text not null references lines(id), day int not null check (day between 0 and 29), qty int not null check (qty > 0), overtime boolean not null default false);
create table work_orders (id bigint generated always as identity primary key, plan_version int not null, order_code text not null, line_id text not null, day int not null, qty int not null, status text not null default 'menunggu_kirim', created_at timestamptz not null default now());
create table purchase_requests (id bigint generated always as identity primary key, material text not null, qty int not null, needed_day int not null, status text not null default 'diajukan', created_at timestamptz not null default now());
create table audit_log (id uuid primary key default gen_random_uuid(), at timestamptz not null default now(), actor text not null, action text not null, input jsonb, reasoning jsonb not null default '[]', result text not null);
create table profiles (user_id uuid primary key references auth.users(id) on delete cascade, role text not null default 'viewer' check (role in ('viewer','planner')));

-- Setiap pengguna baru otomatis menjadi viewer
create function handle_new_user() returns trigger language plpgsql security definer set search_path = public as $$
begin insert into profiles (user_id) values (new.id); return new; end $$;
create trigger on_auth_user_created after insert on auth.users for each row execute function handle_new_user();
insert into profiles (user_id) select id from auth.users on conflict do nothing;

create function is_member() returns boolean language sql stable security definer set search_path = public as
$$ select exists (select 1 from profiles where user_id = auth.uid()) $$;
create function require_planner() returns void language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from profiles where user_id = auth.uid() and role = 'planner') then
    raise exception 'Hanya planner yang boleh melakukan aksi ini';
  end if;
end $$;

-- RLS: pengguna login hanya boleh MEMBACA. Perubahan hanya lewat fungsi di bawah,
-- sehingga audit_log tidak bisa diubah atau dihapus dari aplikasi.
do $$ declare t text; begin
  foreach t in array array['settings','lines','material','orders','allocations','work_orders','purchase_requests','audit_log'] loop
    execute format('alter table %I enable row level security', t);
    execute format('create policy read_%I on %I for select to authenticated using (is_member())', t, t);
  end loop;
end $$;
alter table profiles enable row level security;
create policy own_profile on profiles for select to authenticated using (user_id = auth.uid());

create function report_downtime(p_line text, p_days int) returns void language plpgsql security definer set search_path = public as $$
begin
  perform require_planner();
  update lines set down_days = p_days where id = p_line;
  if not found then raise exception 'Lini tidak ditemukan'; end if;
  update settings set version = version + 1 where id = 1;
  insert into audit_log (actor, action, input, result)
  values (auth.jwt() ->> 'email', 'Status mesin', jsonb_build_object('line', p_line, 'days', p_days),
          case when p_days = 0 then p_line || ' kembali normal' else p_line || ' berhenti ' || p_days || ' hari' end);
end $$;

-- Persetujuan rencana: diverifikasi ulang di server, dalam satu transaksi
create function approve_plan(p_version int, p_order jsonb, p_allocations jsonb, p_expedite boolean, p_input text, p_reasoning jsonb, p_result text)
returns void language plpgsql security definer set search_path = public as $$
declare v int; m material%rowtype; arrival int;
begin
  perform require_planner();
  select version into v from settings where id = 1 for update;
  if v <> p_version then raise exception 'Data sudah berubah, muat ulang lalu buat rencana baru'; end if;

  insert into orders values (p_order->>'code', p_order->>'customer', (p_order->>'qty')::int, (p_order->>'dueDay')::int, (p_order->>'locked')::boolean);
  delete from allocations where true;
  insert into allocations (order_code, line_id, day, qty, overtime)
  select "orderCode", "lineId", day, qty, overtime
  from jsonb_to_recordset(p_allocations) as x("orderCode" text, "lineId" text, day int, qty int, overtime boolean);

  if exists (
    select 1 from allocations a join lines l on l.id = a.line_id
    group by a.line_id, a.day, a.overtime, l.capacity, l.overtime, l.down_days
    having sum(a.qty) > case when a.day < l.down_days then 0 when a.overtime then l.overtime else l.capacity end
  ) then raise exception 'Ditolak: kapasitas lini terlampaui'; end if;

  if exists (
    select 1 from orders o left join allocations a on a.order_code = o.code
    group by o.code, o.qty having coalesce(sum(a.qty), 0) <> o.qty
  ) then raise exception 'Ditolak: ada pesanan yang tidak terjadwal penuh'; end if;

  select * into m from material where id = 1;
  arrival := case when p_expedite then m.expedite_day else m.inbound_day end;
  if exists (
    select 1 from generate_series(0, 29) d
    where (select coalesce(sum(qty), 0) from allocations where day <= d)
          > m.stock + case when d >= arrival then m.inbound_qty else 0 end
  ) then raise exception 'Ditolak: material tidak cukup'; end if;

  if p_expedite then
    insert into purchase_requests (material, qty, needed_day) values (m.name, m.inbound_qty, m.expedite_day);
    update material set inbound_day = expedite_day where id = 1;
  end if;

  update work_orders set status = 'dibatalkan' where status = 'menunggu_kirim';
  insert into work_orders (plan_version, order_code, line_id, day, qty)
  select v + 1, order_code, line_id, day, sum(qty) from allocations group by order_code, line_id, day;

  update settings set version = v + 1 where id = 1;
  insert into audit_log (actor, action, input, reasoning, result)
  values (auth.jwt() ->> 'email', 'Setujui rencana', to_jsonb(p_input), p_reasoning, p_result);
end $$;

revoke execute on function report_downtime, approve_plan from public, anon;
grant execute on function report_downtime, approve_plan to authenticated;

-- Data contoh
insert into settings default values;
insert into lines (id, name, capacity, overtime) values ('L1','Lini 1',100,75), ('L2','Lini 2',100,75);
insert into material (name, stock, inbound_qty, inbound_day, expedite_day) values ('Material kunci',800,1600,5,3);
insert into orders values
 ('SO-1041','PT Sinar Baja',400,3,true), ('SO-1042','CV Maju Teknik',200,3,true),
 ('SO-1043','PT Karya Logam',400,6,false), ('SO-1044','PT Mitra Presisi',300,9,false),
 ('SO-1045','CV Anugerah',300,11,false);
