import { withTransaction } from "./db";

function photoIdFromUrl(url: string | null | undefined) {
  if (!url) return null;
  const match = /\/api\/photos\/(pho_[a-zA-Z0-9_]+)/.exec(url);
  return match?.[1] ?? null;
}

export async function deleteUserData(userId: string) {
  await withTransaction(async (query) => {
    const photoIds = new Set<string>();
    const remember = (id: string | null | undefined, url?: string | null) => {
      if (id && /^pho_[a-zA-Z0-9_]+$/.test(id)) photoIds.add(id);
      const fromUrl = photoIdFromUrl(url);
      if (fromUrl) photoIds.add(fromUrl);
    };

    const ownedRequests = await query<{ photo_id: string | null; photo_url: string | null; poster_url: string | null }>(
      `select photo_id, photo_url, poster_url from requests where requester_id = $1 or photographer_id = $1`,
      [userId],
    );
    for (const row of ownedRequests) {
      remember(row.photo_id, row.photo_url);
      remember(null, row.poster_url);
    }

    const reviews = await query<{ photo_id: string; photo_url: string }>(
      `select photo_id, photo_url from place_reviews where user_id = $1`,
      [userId],
    );
    for (const row of reviews) remember(row.photo_id, row.photo_url);

    await query(
      `delete from place_review_reports
       where user_id = $1
          or review_id in (select id from place_reviews where user_id = $1)`,
      [userId],
    );
    await query(`delete from place_reviews where user_id = $1`, [userId]);
    await query(`delete from reviews where user_id = $1`, [userId]);

    await query(
      `update requests
       set status = case when expires_at > now() then 'open' else status end,
           fulfilled_at = null,
           photographer_id = null,
           photo_id = null,
           photo_url = null,
           poster_url = null,
           capture_lat = null,
           capture_lng = null,
           location_mode = null,
           captured_at = null
       where photographer_id = $1 and requester_id <> $1`,
      [userId],
    );
    await query(`delete from requests where requester_id = $1`, [userId]);
    await query(`delete from ledger where user_id = $1`, [userId]);
    await query(`update businesses set created_by = null where created_by = $1`, [userId]);
    await query(`delete from sessions where user_id = $1`, [userId]);
    await query(`delete from users where id = $1`, [userId]);

    for (const photoId of photoIds) {
      await query(
        `delete from photos
         where id = $1
           and not exists (select 1 from requests where photo_id = $1 or photo_url = $2 or poster_url = $2)
           and not exists (select 1 from place_reviews where photo_id = $1 or photo_url = $2)`,
        [photoId, `/api/photos/${photoId}`],
      );
    }
  });
}
