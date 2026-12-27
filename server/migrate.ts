import {db} from './db'
await db.transaction(async transaction=>{
 await db.query(`CREATE TABLE IF NOT EXISTS businesses(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), name text NOT NULL,
 mode text NOT NULL CHECK(mode IN ('Cloud','Desktop')),
 license text NOT NULL CHECK(license IN ('trial','monthly','permanent')),
 expires timestamptz, active boolean NOT NULL DEFAULT true,
 created timestamptz DEFAULT now(),CHECK((license='permanent')=(expires IS NULL))
 );
 ALTER TABLE businesses ADD COLUMN IF NOT EXISTS industry text NOT NULL DEFAULT 'CELULARES' CHECK (industry='CELULARES');
 CREATE TABLE IF NOT EXISTS users(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), business uuid REFERENCES businesses,
 email text UNIQUE NOT NULL, hash text NOT NULL, reset boolean NOT NULL DEFAULT true,
 role text NOT NULL CHECK(role IN ('ROOT','PROPIETARIO','ADMINISTRADOR','VENDEDOR','TECNICO','CAJERO')),
 CHECK((role='ROOT')=(business IS NULL)),UNIQUE(business,id));
 UPDATE users SET reset=false WHERE role='PROPIETARIO' AND reset=true;
 CREATE TABLE IF NOT EXISTS sessions(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), owner uuid REFERENCES users NOT NULL,
 refresh text NOT NULL, expires timestamptz);
 ALTER TABLE sessions ALTER COLUMN expires DROP NOT NULL;
 CREATE INDEX IF NOT EXISTS sessions_refresh ON sessions(refresh);
 CREATE INDEX IF NOT EXISTS session_owner ON sessions(owner);
 CREATE TABLE IF NOT EXISTS audit(id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 actor uuid REFERENCES users, action text, target uuid, created timestamptz DEFAULT now());
 CREATE TABLE IF NOT EXISTS plans(mode text PRIMARY KEY, price integer CHECK(price>=0), days integer CHECK(days>0));
 INSERT INTO plans VALUES ('Cloud',20000,15),('Desktop',180000,15) ON CONFLICT DO NOTHING;
 CREATE TABLE IF NOT EXISTS commercial(
 business uuid PRIMARY KEY REFERENCES businesses, data jsonb NOT NULL);
 CREATE UNIQUE INDEX IF NOT EXISTS catalog_slug ON commercial ((data->'catalog'->>'slug'));
 CREATE TABLE IF NOT EXISTS operations(
 business uuid REFERENCES businesses, id uuid, actor uuid, created timestamptz DEFAULT now(),
 PRIMARY KEY(business,id), FOREIGN KEY(business,actor) REFERENCES users(business,id));
 CREATE TABLE IF NOT EXISTS devices(
 business uuid REFERENCES businesses, id uuid, enabled boolean DEFAULT true,
 last_seen timestamptz DEFAULT now(),PRIMARY KEY(business,id));
 CREATE TABLE IF NOT EXISTS payments(
 id uuid PRIMARY KEY, business uuid NOT NULL REFERENCES businesses,
 amount integer NOT NULL CHECK(amount>0),currency text NOT NULL CHECK(currency IN ('ARS','USD')),
 method text NOT NULL,paid date NOT NULL,expires date,license text NOT NULL,
 discount integer NOT NULL DEFAULT 0 CHECK(discount>=0),promotion text,
 actor uuid NOT NULL REFERENCES users);
 CREATE INDEX IF NOT EXISTS payments_business ON payments(business,paid);
 `,{transaction})
})
await db.close()
