-- Prerequisites are pg_cron, pg_net, vault and pgcrypto. Store a dedicated
-- random 32-byte hex value in Vault as daftar-public-queue-v1. Configure
-- the identical value as DAFTAR_PULSE_KEY in the worker's secret settings.
-- The outbound request contains only a one-use minute signature.
select cron.schedule('daftar-public-queue-v1','* * * * *',$job$
 with stamp as (select floor(extract(epoch from now())/60)::bigint::text as minute)
 select net.http_post(
   url:='https://daftar.occultkranti.com/api/director/pulse',
   headers:=jsonb_build_object(
      'Content-Type','application/json',
      'X-Daftar-Minute',stamp.minute,
      'X-Daftar-Signature',encode(extensions.hmac('daftar/office/tick/v1/'||stamp.minute, key.decrypted_secret,'sha256'),'hex')
   ),
   body:='{}'::jsonb,timeout_milliseconds:=135000
 ) from stamp cross join vault.decrypted_secrets key
 where key.name='daftar-public-queue-v1';
$job$);
