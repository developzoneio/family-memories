-- Three years of posts: 5,000 posts with 30,000 photos (SPEC-007 plan §9). Everything is invented.
--
-- It starts from the 24 photos that make-photos.mjs uploaded, which the application has rendered. Each new photo takes
-- the values of one of them, and speed_links says which files link-photos.pl must give it. The 24 are then removed.

\set ON_ERROR_STOP on

BEGIN;

CREATE TEMP TABLE pool ON COMMIT DROP AS
SELECT row_number() OVER (ORDER BY created_at, id) - 1 AS slot, photos.*
FROM photos
WHERE state = 'Ready';

DO $$
BEGIN
    IF (SELECT count(*) FROM pool) <> 24 OR (SELECT count(*) FROM photos) <> 24 THEN
        RAISE EXCEPTION 'Expected 24 rendered photos and nothing else';
    END IF;
END $$;

-- Post 1 is the newest: yesterday at 21:00 in Vietnam, whenever this runs, and the first five have fixed numbers of
-- photos. The first screens of Home and of the timeline are then always the same. After them a pattern of 20 numbers
-- repeats, with 6 photos on average, and the last 15 posts make the total exactly 30,000.
CREATE TEMP TABLE new_posts ON COMMIT DROP AS
SELECT
    n,
    -- As the application makes them, by the time of posting: they order the posts of one day in the timeline
    uuidv7(created_at - clock_timestamp()) AS id,
    ('00000000-0000-7000-8000-'
        || lpad((CASE WHEN n = 1 THEN 1 ELSE 1 + (n * 13) % 49 END)::text, 12, '0'))::uuid AS author_id,
    created_at,
    CASE
        WHEN n <= 5 THEN (ARRAY[3, 1, 5, 2, 20])[n]
        WHEN n = 5000 THEN 5
        WHEN n > 4985 THEN 6
        ELSE (ARRAY[1, 1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6, 7, 8, 8, 9, 9, 10, 12, 20])
            [1 + (n * 7) % 20]
    END AS photo_count
FROM generate_series(1, 5000) AS n
CROSS JOIN LATERAL (
    -- Three years from end to end
    SELECT ((now() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date - 1 + time '21:00') AT TIME ZONE 'Asia/Ho_Chi_Minh'
        - (n - 1) * interval '18921 seconds'
) AS posted(created_at);

INSERT INTO posts (id, author_id, request_id, created_at, post_date, caption, edited_at)
SELECT
    id,
    author_id,
    gen_random_uuid(),
    created_at,
    (created_at AT TIME ZONE 'Asia/Ho_Chi_Minh')::date - CASE WHEN n % 17 = 0 THEN 40 ELSE 0 END,
    CASE
        WHEN n % 25 = 3 THEN repeat('Một dòng của một chú thích dài, viết để thử (không có thật).' || E'\n', 10)
        WHEN n % 4 = 0 THEN NULL
        ELSE (ARRAY[
            'Cuối tuần cả nhà ra vườn.',
            'Bữa cơm tối hôm nay, ai cũng khen ngon 😄',
            'Chuyến đi biển (chuyện bịa để thử tốc độ). Trời xanh, sóng nhẹ, các cháu nghịch cát cả buổi chiều.',
            'Sinh nhật vui!',
            'Ảnh cũ tìm được trong tủ.'])[1 + n % 5]
    END,
    CASE WHEN n % 40 = 7 THEN created_at + interval '1 hour' END
FROM new_posts;

CREATE TEMP TABLE new_photos ON COMMIT DROP AS
SELECT
    gen_random_uuid() AS id,
    post.id AS post_id,
    post.author_id,
    post.created_at - interval '2 minutes' AS created_at,
    position,
    (row_number() OVER (ORDER BY post.n, position) - 1) % 24 AS slot
FROM new_posts AS post
CROSS JOIN LATERAL generate_series(0, post.photo_count - 1) AS position;

INSERT INTO photos (id, uploader_id, created_at, original_format, original_bytes, original_sha256, width, height,
    renditions_bytes, state, attempts, next_attempt_at, locked_until, failure)
SELECT photo.id, photo.author_id, photo.created_at, pool.original_format, pool.original_bytes, pool.original_sha256,
    pool.width, pool.height, pool.renditions_bytes, 'Ready', pool.attempts, NULL, NULL, NULL
FROM new_photos AS photo
JOIN pool ON pool.slot = photo.slot;

INSERT INTO post_photos (photo_id, post_id, position)
SELECT id, post_id, position FROM new_photos;

INSERT INTO comments (id, post_id, author_id, request_id, created_at, text)
SELECT gen_random_uuid(), id,
    ('00000000-0000-7000-8000-' || lpad((1 + (n + number * 11) % 47)::text, 12, '0'))::uuid,
    gen_random_uuid(), created_at + number * interval '10 minutes', 'Bình luận số ' || number || ' (để thử).'
FROM new_posts
CROSS JOIN generate_series(1, 2) AS number
WHERE n % 3 = 0;

INSERT INTO reactions (post_id, member_id, kind, created_at)
SELECT id,
    ('00000000-0000-7000-8000-' || lpad((1 + (n + number * 17) % 47)::text, 12, '0'))::uuid,
    (ARRAY['heart', 'like', 'laugh', 'wow', 'sad'])[1 + (n + number) % 5],
    created_at + number * interval '5 minutes'
FROM new_posts
CROSS JOIN generate_series(0, 2) AS number
WHERE n % 2 = 0;

-- One line for each file: the source and the new name of it, in the photo folder
CREATE TABLE speed_links AS
SELECT file.source, file.target
FROM new_photos AS photo
JOIN pool ON pool.slot = photo.slot
CROSS JOIN LATERAL (
    VALUES (to_char(pool.created_at AT TIME ZONE 'UTC', 'YYYY/MM'),
        to_char(photo.created_at AT TIME ZONE 'UTC', 'YYYY/MM'))
) AS month(source, target)
CROSS JOIN LATERAL (
    VALUES
        ('originals/' || month.source || '/' || pool.id || '.jpg',
            'originals/' || month.target || '/' || photo.id || '.jpg'),
        ('renditions/' || month.source || '/' || pool.id || '-s.webp',
            'renditions/' || month.target || '/' || photo.id || '-s.webp'),
        ('renditions/' || month.source || '/' || pool.id || '-m.webp',
            'renditions/' || month.target || '/' || photo.id || '-m.webp'),
        ('renditions/' || month.source || '/' || pool.id || '-l.webp',
            'renditions/' || month.target || '/' || photo.id || '-l.webp')
) AS file(source, target);

DELETE FROM photos WHERE id IN (SELECT id FROM pool);

COMMIT;

ANALYZE;
