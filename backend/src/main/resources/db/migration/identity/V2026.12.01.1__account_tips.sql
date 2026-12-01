SET LOCAL lock_timeout = '5s';

-- The context tips of the user interface, per account: switched off by the person (NULL counts as
-- on) and the set of tips seen (NULL counts as none). Plain values, no point in time or counter.
ALTER TABLE users ADD COLUMN tips_off boolean;
ALTER TABLE users ADD COLUMN tips_seen text[];
