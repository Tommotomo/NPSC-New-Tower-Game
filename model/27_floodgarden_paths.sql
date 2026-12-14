-- 26_windmane.sql 이후. training_path 한 행은 양방향으로 열린다.
PRAGMA foreign_keys = ON;
BEGIN IMMEDIATE;

INSERT INTO training_place(id,label)
SELECT 'tower0','0층 ' || name FROM tower_zone WHERE id='Z00';
INSERT INTO training_path(a,b) VALUES
 ('bellgate','floodgarden'), ('floodgarden','tower0');

-- 길만 발견한다. 이전 저장의 현재 위치, 방문 순서와 경과 턴은 유지한다.
INSERT INTO training_discovery(save_id,place_id)
SELECT p.save_id,e.destination FROM training_progress AS p
JOIN training_exit AS e ON e.origin=p.place_id
WHERE (e.origin='floodgarden' AND e.destination IN ('bellgate','tower0'))
   OR (e.origin='bellgate' AND e.destination='floodgarden')
ON CONFLICT(save_id,place_id) DO NOTHING;

COMMIT;
