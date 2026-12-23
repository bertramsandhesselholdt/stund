/* Forbindelsen til Supabase. Begge værdier må gerne ligge offentligt: adgangen styres af login og reglerne i supabase/schema.sql.
   Læg ALDRIG en nøgle, der starter med sb_secret_, eller en service_role-nøgle her. */
'use strict';
const SUPABASE={
  url:'', // fx https://abcdefgh.supabase.co
  key:'', // publishable key, starter med sb_publishable_
};
