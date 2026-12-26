update requests
set request_type = case
      when bounty_cents <= 0 then 'free_photo'
      else 'special_request'
    end,
    media_kind = 'photo',
    business_id = null
where request_type = 'business_review';

update users
set wallet_cents = wallet_cents + refund.amount_cents
from (
  select requester_id, sum(bounty_cents - 100) as amount_cents
  from requests
  where request_type = 'paid_video'
    and status = 'open'
    and photographer_id is null
    and bounty_cents > 100
  group by requester_id
) as refund
where users.id = refund.requester_id;

insert into ledger (id, user_id, amount_cents, kind, request_id)
select
  'led_paid_video_' || id,
  requester_id,
  bounty_cents - 100,
  'refund',
  id
from requests
where request_type = 'paid_video'
  and status = 'open'
  and photographer_id is null
  and bounty_cents > 100
on conflict (id) do nothing;

update requests
set bounty_cents = 100
where request_type = 'paid_video'
  and status = 'open'
  and photographer_id is null
  and bounty_cents <> 100;

update requests
set business_id = null
where business_id is not null;
