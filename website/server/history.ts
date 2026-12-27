import { db } from './db';

export async function initHistory() {
  await db.query(`CREATE TABLE IF NOT EXISTS panel_history(
 seq BIGSERIAL PRIMARY KEY, recorded TIMESTAMPTZ DEFAULT now(), category TEXT NOT NULL,
 actor TEXT NOT NULL, action TEXT NOT NULL, target TEXT NOT NULL, detail TEXT NOT NULL)`);
  await db.query('CREATE INDEX IF NOT EXISTS panel_history_category ON panel_history (category,seq DESC)');
  await db.query(`CREATE TABLE IF NOT EXISTS panel_removed(
 id TEXT PRIMARY KEY, removed TIMESTAMPTZ DEFAULT now(), snapshot TEXT NOT NULL)`);
  await db.query(`CREATE OR REPLACE FUNCTION panel_history_sync() RETURNS trigger AS $$
 DECLARE previous text; current_value text;
 BEGIN
 BEGIN
 IF TG_OP='DELETE' AND OLD.name='collectible' AND OLD.type='old' THEN
 INSERT INTO panel_removed(id,snapshot) VALUES(OLD.id,OLD.value)
 ON CONFLICT(id) DO UPDATE SET snapshot=excluded.snapshot,removed=now();
 ELSIF NEW.name='auctionHouse' AND TG_OP<>'DELETE' THEN
 IF NOT pg_input_is_valid(NEW.value,'jsonb') OR NOT pg_input_is_valid(OLD.value,'jsonb') THEN RETURN NULL; END IF;
 INSERT INTO panel_history(category,actor,action,target,detail)
 SELECT 'economy','bot',CASE WHEN before_item.value IS NULL THEN 'Listed' WHEN after_item.value IS NULL THEN 'Closed' ELSE 'Bid' END,
 COALESCE(after_item.key,before_item.key),concat_ws(' · ', 'Catch '||(a->>'nation'), 'Seller '||(a->>'seller'), 'Bid '||(a->>'bid'),'Bidder '||NULLIF(a->>'bidder',''))
 FROM jsonb_each(CASE WHEN jsonb_typeof(OLD.value::jsonb->'auctions')='object' THEN OLD.value::jsonb->'auctions' ELSE '{}' END) AS before_item
 FULL JOIN jsonb_each(CASE WHEN jsonb_typeof(NEW.value::jsonb->'auctions')='object' THEN NEW.value::jsonb->'auctions' ELSE '{}' END) AS after_item USING(key)
 CROSS JOIN LATERAL (SELECT COALESCE(after_item.value,before_item.value) AS a) AS summary
 WHERE before_item.value IS DISTINCT FROM after_item.value;
 ELSIF NEW.name='balance' AND NEW.type='user' THEN
 previous:=COALESCE(OLD.value,'0'); current_value:=NEW.value;
 ELSIF NEW.name='collectible' AND NEW.type='old' AND TG_OP='UPDATE' THEN
 IF pg_input_is_valid(OLD.value,'jsonb') AND pg_input_is_valid(NEW.value,'jsonb') THEN
 previous:=OLD.value::jsonb->>'author'; current_value:=NEW.value::jsonb->>'author';
 END IF;
 END IF;
 IF previous IS NOT NULL AND current_value IS NOT NULL AND previous<>current_value THEN
 INSERT INTO panel_history(category,actor,action,target,detail) VALUES('economy','bot',
 CASE WHEN NEW.name='balance' THEN 'Balance' ELSE 'Transfer' END,NEW.id,previous||' → '||current_value);
 END IF;
 -- Keeping history must never fail the bot's own write.
 EXCEPTION WHEN OTHERS THEN
 RAISE WARNING 'panel history skipped: %', SQLERRM;
 END;
 RETURN NULL;
 END $$ LANGUAGE plpgsql`);
  await db.query(`CREATE OR REPLACE TRIGGER panel_history_write AFTER INSERT OR UPDATE OR DELETE ON record
 FOR EACH ROW EXECUTE FUNCTION panel_history_sync()`);
}
export async function audit(actor: number, action: string, target: string, detail: string) {
  await db.query("INSERT INTO panel_history(category,actor,action,target,detail) VALUES('staff',$1,$2,$3,$4)", [
    'panel:' + actor,
    action,
    target,
    detail,
  ]);
}
