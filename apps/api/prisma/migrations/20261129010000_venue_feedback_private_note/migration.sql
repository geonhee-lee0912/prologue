-- 작성자에게만 반환하는 선택 메모. 기존 방문 행의 원래 상태와 RLS를 유지한다.
ALTER TABLE verified_venue_visits ADD COLUMN private_note VARCHAR(200);
