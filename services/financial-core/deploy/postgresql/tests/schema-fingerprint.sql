-- CORE_ZERO 15A.3: Fingerprint estrutural somente leitura para comparacao de paridade (12 dimensoes).
-- Formato: SECTION|KEY|VALUE ordenado deterministically, normalizando objetos de extensoes e dados volateis.

WITH ext_classes AS (
  SELECT d.objid AS oid FROM pg_catalog.pg_depend d
  WHERE d.classid = 'pg_catalog.pg_class'::regclass AND d.deptype = 'e'
),
ext_procs AS (
  SELECT d.objid AS oid FROM pg_catalog.pg_depend d
  WHERE d.classid = 'pg_catalog.pg_proc'::regclass AND d.deptype = 'e'
),
ext_types AS (
  SELECT d.objid AS oid FROM pg_catalog.pg_depend d
  WHERE d.classid = 'pg_catalog.pg_type'::regclass AND d.deptype = 'e'
),
rows_out AS (
  -- 1. SCHEMA
  SELECT 'SCHEMA' AS sec, n.nspname AS k,
         'owner=' || pg_catalog.pg_get_userbyid(n.nspowner) AS v
  FROM pg_catalog.pg_namespace n
  WHERE n.nspname IN ('public', 'fc_sec', 'presentation')

  UNION ALL
  -- 2. TABLE
  SELECT 'TABLE', n.nspname || '.' || c.relname,
         'kind=' || c.relkind::text || '|owner=' || pg_catalog.pg_get_userbyid(c.relowner)
         || '|rls=' || c.relrowsecurity::text || '|force=' || c.relforcerowsecurity::text
  FROM pg_catalog.pg_class c
  JOIN pg_catalog.pg_namespace n ON n.oid = c.relnamespace
  WHERE n.nspname IN ('public', 'fc_sec', 'presentation')
    AND c.relkind IN ('r', 'p')
    AND c.oid NOT IN (SELECT oid FROM ext_classes)

  UNION ALL
  -- 3. COLUMN
  SELECT 'COLUMN', n.nspname || '.' || c.relname || '.' || a.attname,
         'pos=' || a.attnum::text || '|type=' || pg_catalog.format_type(a.atttypid, a.atttypmod)
         || '|notnull=' || a.attnotnull::text
         || '|default=' || COALESCE(pg_catalog.regexp_replace(pg_catalog.pg_get_expr(ad.adbin, ad.adrelid), '[[:space:]]+', ' ', 'g'), '<NULL>')
  FROM pg_catalog.pg_attribute a
  JOIN pg_catalog.pg_class c ON c.oid = a.attrelid
  JOIN pg_catalog.pg_namespace n ON n.oid = c.relnamespace
  LEFT JOIN pg_catalog.pg_attrdef ad ON ad.adrelid = a.attrelid AND ad.adnum = a.attnum
  WHERE n.nspname IN ('public', 'fc_sec', 'presentation')
    AND c.relkind IN ('r', 'p')
    AND c.oid NOT IN (SELECT oid FROM ext_classes)
    AND a.attnum > 0 AND NOT a.attisdropped

  UNION ALL
  -- 4. TYPE (enums/domains/composite customizados)
  SELECT 'TYPE', n.nspname || '.' || t.typname,
         'typtype=' || t.typtype::text || '|owner=' || pg_catalog.pg_get_userbyid(t.typowner)
         || '|notnull=' || t.typnotnull::text
  FROM pg_catalog.pg_type t
  JOIN pg_catalog.pg_namespace n ON n.oid = t.typnamespace
  WHERE n.nspname IN ('public', 'fc_sec', 'presentation')
    AND t.typtype IN ('d', 'e', 'r', 'm')
    AND t.oid NOT IN (SELECT oid FROM ext_types)

  UNION ALL
  -- 5. CONSTRAINT
  SELECT 'CONSTRAINT', n.nspname || '.' || c.relname || '.' || con.conname,
         'type=' || con.contype::text || '|def=' || pg_catalog.regexp_replace(pg_catalog.pg_get_constraintdef(con.oid, true), '[[:space:]]+', ' ', 'g')
  FROM pg_catalog.pg_constraint con
  JOIN pg_catalog.pg_class c ON c.oid = con.conrelid
  JOIN pg_catalog.pg_namespace n ON n.oid = c.relnamespace
  WHERE n.nspname IN ('public', 'fc_sec', 'presentation')
    AND c.oid NOT IN (SELECT oid FROM ext_classes)

  UNION ALL
  -- 6. INDEX
  SELECT 'INDEX', n.nspname || '.' || tc.relname || '.' || ic.relname,
         pg_catalog.regexp_replace(pg_catalog.pg_get_indexdef(i.indexrelid), '[[:space:]]+', ' ', 'g')
  FROM pg_catalog.pg_index i
  JOIN pg_catalog.pg_class tc ON tc.oid = i.indrelid
  JOIN pg_catalog.pg_class ic ON ic.oid = i.indexrelid
  JOIN pg_catalog.pg_namespace n ON n.oid = tc.relnamespace
  WHERE n.nspname IN ('public', 'fc_sec', 'presentation')
    AND tc.oid NOT IN (SELECT oid FROM ext_classes)
    AND ic.oid NOT IN (SELECT oid FROM ext_classes)

  UNION ALL
  -- 7. FUNCTION
  SELECT 'FUNCTION', n.nspname || '.' || p.proname || '(' || pg_catalog.pg_get_function_identity_arguments(p.oid) || ')',
         'owner=' || pg_catalog.pg_get_userbyid(p.proowner) || '|secdef=' || p.prosecdef::text
         || '|proconfig=' || COALESCE(array_to_string(ARRAY(SELECT x FROM unnest(p.proconfig) x ORDER BY x), ','), '<NULL>')
  FROM pg_catalog.pg_proc p
  JOIN pg_catalog.pg_namespace n ON n.oid = p.pronamespace
  WHERE n.nspname IN ('public', 'fc_sec', 'presentation')
    AND p.oid NOT IN (SELECT oid FROM ext_procs)

  UNION ALL
  -- 8. TRIGGER
  SELECT 'TRIGGER', n.nspname || '.' || c.relname || '.' || tg.tgname,
         pg_catalog.regexp_replace(pg_catalog.pg_get_triggerdef(tg.oid, true), '[[:space:]]+', ' ', 'g')
  FROM pg_catalog.pg_trigger tg
  JOIN pg_catalog.pg_class c ON c.oid = tg.tgrelid
  JOIN pg_catalog.pg_namespace n ON n.oid = c.relnamespace
  WHERE n.nspname IN ('public', 'fc_sec', 'presentation')
    AND NOT tg.tgisinternal
    AND c.oid NOT IN (SELECT oid FROM ext_classes)

  UNION ALL
  -- 9. ROLE (8 roles cz_fc_*)
  SELECT 'ROLE', r.rolname,
         'super=' || r.rolsuper::text || '|bypassrls=' || r.rolbypassrls::text
         || '|createrole=' || r.rolcreaterole::text || '|createdb=' || r.rolcreatedb::text
         || '|repl=' || r.rolreplication::text || '|login=' || r.rolcanlogin::text
         || '|inherit=' || r.rolinherit::text
         || '|member_of=' || COALESCE((
              SELECT string_agg(g.rolname || '(inherit=' || m.inherit_option::text || ',set=' || m.set_option::text || ')', ',' ORDER BY g.rolname)
              FROM pg_catalog.pg_auth_members m
              JOIN pg_catalog.pg_roles g ON g.oid = m.roleid
              WHERE m.member = r.oid
            ), '<NONE>')
  FROM pg_catalog.pg_roles r
  WHERE r.rolname LIKE 'cz_fc_%'

  UNION ALL
  -- 10A. GRANT schemas
  SELECT 'GRANT', 'schema:' || n.nspname,
         COALESCE((
           SELECT string_agg(
             CASE WHEN a.grantee = 0 THEN 'PUBLIC' ELSE pg_catalog.pg_get_userbyid(a.grantee) END
             || ':' || a.privilege_type || ':' || a.is_grantable::text,
             ',' ORDER BY 1
           )
           FROM pg_catalog.aclexplode(COALESCE(n.nspacl, pg_catalog.acldefault('n', n.nspowner))) a
           WHERE a.grantee = 0 OR pg_catalog.pg_get_userbyid(a.grantee) LIKE 'cz_fc_%'
         ), '<NONE>')
  FROM pg_catalog.pg_namespace n
  WHERE n.nspname IN ('public', 'fc_sec', 'presentation')

  UNION ALL
  -- 10B. GRANT tabelas/sequencias
  SELECT 'GRANT', CASE WHEN c.relkind = 'S' THEN 'seq:' ELSE 'table:' END || n.nspname || '.' || c.relname,
         COALESCE((
           SELECT string_agg(
             CASE WHEN a.grantee = 0 THEN 'PUBLIC' ELSE pg_catalog.pg_get_userbyid(a.grantee) END
             || ':' || a.privilege_type || ':' || a.is_grantable::text,
             ',' ORDER BY 1
           )
           FROM pg_catalog.aclexplode(COALESCE(c.relacl, pg_catalog.acldefault(
             CASE WHEN c.relkind = 'S' THEN 'S'::"char" ELSE 'r'::"char" END, c.relowner
           ))) a
           WHERE a.grantee = 0 OR pg_catalog.pg_get_userbyid(a.grantee) LIKE 'cz_fc_%'
         ), '<NONE>')
  FROM pg_catalog.pg_class c
  JOIN pg_catalog.pg_namespace n ON n.oid = c.relnamespace
  WHERE n.nspname IN ('public', 'fc_sec', 'presentation')
    AND c.relkind IN ('r', 'p', 'S')
    AND c.oid NOT IN (SELECT oid FROM ext_classes)

  UNION ALL
  -- 10C. GRANT funcoes proprias + default ACLs
  SELECT 'GRANT', 'func:' || n.nspname || '.' || p.proname || '(' || pg_catalog.pg_get_function_identity_arguments(p.oid) || ')',
         COALESCE((
           SELECT string_agg(
             CASE WHEN a.grantee = 0 THEN 'PUBLIC' ELSE pg_catalog.pg_get_userbyid(a.grantee) END
             || ':' || a.privilege_type || ':' || a.is_grantable::text,
             ',' ORDER BY 1
           )
           FROM pg_catalog.aclexplode(COALESCE(p.proacl, pg_catalog.acldefault('f', p.proowner))) a
           WHERE a.grantee = 0 OR pg_catalog.pg_get_userbyid(a.grantee) LIKE 'cz_fc_%'
         ), '<NONE>')
  FROM pg_catalog.pg_proc p
  JOIN pg_catalog.pg_namespace n ON n.oid = p.pronamespace
  WHERE n.nspname IN ('public', 'fc_sec', 'presentation')
    AND p.oid NOT IN (SELECT oid FROM ext_procs)

  UNION ALL
  SELECT 'GRANT', 'default_acl:' || r.rolname || ':' || COALESCE(n.nspname, 'GLOBAL') || ':' || da.defaclobjtype::text,
         COALESCE((
           SELECT string_agg(
             CASE WHEN a.grantee = 0 THEN 'PUBLIC' ELSE pg_catalog.pg_get_userbyid(a.grantee) END
             || ':' || a.privilege_type,
             ',' ORDER BY 1
           )
           FROM pg_catalog.aclexplode(da.defaclacl) a
         ), '<EMPTY>')
  FROM pg_catalog.pg_default_acl da
  JOIN pg_catalog.pg_roles r ON r.oid = da.defaclrole
  LEFT JOIN pg_catalog.pg_namespace n ON n.oid = da.defaclnamespace
  WHERE r.rolname IN ('cz_fc_owner', 'cz_fc_migrator')

  UNION ALL
  -- 11. POLICY
  SELECT 'POLICY', pol.schemaname || '.' || pol.tablename || '.' || pol.policyname,
         'cmd=' || pol.cmd || '|perm=' || pol.permissive
         || '|roles=' || array_to_string(ARRAY(SELECT r::text FROM unnest(pol.roles) r ORDER BY r::text), ',')
         || '|qual=' || COALESCE(pg_catalog.regexp_replace(pol.qual, '[[:space:]]+', ' ', 'g'), '<NULL>')
         || '|check=' || COALESCE(pg_catalog.regexp_replace(pol.with_check, '[[:space:]]+', ' ', 'g'), '<NULL>')
  FROM pg_catalog.pg_policies pol
  WHERE pol.schemaname IN ('public', 'fc_sec', 'presentation')

  UNION ALL
  -- 12. MIGRATION
  SELECT 'MIGRATION', version, 'sha256=' || checksum_sha256
  FROM public.schema_migrations
)
SELECT sec || '|' || k || '|' || v
FROM rows_out
ORDER BY sec, k, v;
