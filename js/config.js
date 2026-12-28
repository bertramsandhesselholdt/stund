/* Forbindelsen til Supabase. Begge værdier må gerne ligge offentligt: adgangen styres af login og reglerne i supabase/schema.sql.
   Læg ALDRIG en nøgle, der starter med sb_secret_, eller en service_role-nøgle her. */
'use strict';
const CHESS_USER='bertramm19'; // på Chess.com, med små bogstaver. Bruges til mål, der følger skakratingen (js/rating.js)
const SUPABASE={
  url:'https://ncrswbyjdwcchdycsaev.supabase.co',
  key:'sb_publishable_YN1GR96ArFFgAUT9GOB2rQ_Hbf0xiwY', // publishable key, må gerne være offentlig
};
