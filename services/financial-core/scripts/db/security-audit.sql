-- CORE_ZERO 15A.1 - Auditoria de segurança 100% somente leitura (vetores V01..V10)
-- Formato de saída por linha: vector_id|status|detail (status in PASS, FAIL, INFO)

-- V01: Roles cz_fc_* privilégios
WITH v01_bad AS (
  SELECT rolname || '|super=' || rolsuper::text || '|bypassrls=' || rolbypassrls::text
         || '|createrole=' || rolcreaterole::text || '|createdb=' || rolcreatedb::text
         || '|replication=' || rolreplication::text AS msg
  FROM pg_catalog.pg_roles
  WHERE rolname LIKE 'cz_fc_%'
    AND (rolsuper OR rolbypassrls OR rolcreaterole OR rolcreatedb OR rolreplication)
  ORDER BY rolname
),
v01_missing AS (
  SELECT 'role_ausente=' || e.rolname AS msg
  FROM (VALUES ('cz_fc_owner'),('cz_fc_migrator'),('cz_fc_runtime'),('cz_fc_auditor'),
               ('cz_fc_reconciler'),('cz_fc_readonly'),('cz_fc_backup'),('cz_fc_monitor')) AS e(rolname)
  LEFT JOIN pg_catalog.pg_roles r ON r.rolname = e.rolname
  WHERE r.rolname IS NULL
  ORDER BY e.rolname
),
v01_violations AS (
  SELECT msg FROM v01_bad
  UNION ALL
  SELECT msg FROM v01_missing
)
SELECT 'V01|FAIL|' || msg FROM v01_violations
UNION ALL
SELECT 'V01|PASS|Todas as 8 roles esperadas existem ('
       || (SELECT count(*)::text FROM pg_catalog.pg_roles WHERE rolname LIKE 'cz_fc_%')
       || ' cz_fc_*) sem SUPERUSER/BYPASSRLS/CREATEROLE/CREATEDB/REPLICATION.'
WHERE NOT EXISTS (SELECT 1 FROM v01_violations);

-- V02: Memberships transitivas em roles operacionais
WITH RECURSIVE members AS (
  SELECT m.member AS member_oid, m.roleid AS group_oid,
         ARRAY[r_mem.rolname::text, r_grp.rolname::text] AS path
  FROM pg_catalog.pg_auth_members m
  JOIN pg_catalog.pg_roles r_mem ON r_mem.oid = m.member
  JOIN pg_catalog.pg_roles r_grp ON r_grp.oid = m.roleid
  WHERE r_mem.rolname IN ('cz_fc_runtime','cz_fc_auditor','cz_fc_reconciler','cz_fc_readonly','cz_fc_backup','cz_fc_monitor')
  UNION ALL
  SELECT ms.member_oid, m2.roleid AS group_oid, ms.path || r_grp2.rolname::text
  FROM members ms
  JOIN pg_catalog.pg_auth_members m2 ON m2.member = ms.group_oid
  JOIN pg_catalog.pg_roles r_grp2 ON r_grp2.oid = m2.roleid
  WHERE NOT (r_grp2.rolname::text = ANY(ms.path))
),
v02_violations AS (
  SELECT r_mem.rolname || ' -> ' || r_grp.rolname || ' (' || array_to_string(ms.path, ' -> ') || ')' AS msg
  FROM members ms
  JOIN pg_catalog.pg_roles r_mem ON r_mem.oid = ms.member_oid
  JOIN pg_catalog.pg_roles r_grp ON r_grp.oid = ms.group_oid
  WHERE r_grp.rolname IN ('cz_fc_owner','cz_fc_migrator','pg_read_all_data','pg_write_all_data')
     OR r_grp.rolsuper
     OR r_grp.rolbypassrls
     OR (r_grp.rolname = 'pg_monitor' AND r_mem.rolname <> 'cz_fc_monitor')
  ORDER BY 1
)
SELECT 'V02|FAIL|' || msg FROM v02_violations
UNION ALL
SELECT 'V02|PASS|Zero memberships indevidas em roles operacionais (cz_fc_monitor->pg_monitor='
       || CASE WHEN EXISTS (SELECT 1 FROM pg_catalog.pg_roles WHERE rolname = 'cz_fc_monitor')
                    AND pg_has_role('cz_fc_monitor', 'pg_monitor', 'MEMBER') THEN '1' ELSE '0' END
       || ').'
WHERE NOT EXISTS (SELECT 1 FROM v02_violations);

-- V03: RLS + FORCE RLS nas 10 tabelas de public e 2 de presentation
WITH domain_tables AS (
  SELECT n.nspname, c.relname, c.relrowsecurity, c.relforcerowsecurity
  FROM pg_catalog.pg_class c
  JOIN pg_catalog.pg_namespace n ON n.oid = c.relnamespace
  WHERE c.relkind IN ('r', 'p')
    AND ((n.nspname = 'public' AND c.relname <> 'schema_migrations') OR n.nspname = 'presentation')
    AND NOT EXISTS (
      SELECT 1 FROM pg_catalog.pg_depend d
      WHERE d.classid = 'pg_catalog.pg_class'::regclass AND d.objid = c.oid AND d.deptype = 'e'
    )
),
v03_counts AS (
  SELECT
    count(*) FILTER (WHERE nspname = 'public' AND relrowsecurity AND relforcerowsecurity) AS pub_ok,
    count(*) FILTER (WHERE nspname = 'presentation' AND relrowsecurity AND relforcerowsecurity) AS pres_ok
  FROM domain_tables
),
v03_violations AS (
  SELECT nspname || '.' || relname || '|rls=' || relrowsecurity::text || '|force=' || relforcerowsecurity::text AS msg
  FROM domain_tables
  WHERE NOT relrowsecurity OR NOT relforcerowsecurity
  UNION ALL
  SELECT 'public_rls_count=' || pub_ok::text || ' (esperado >= 10)' FROM v03_counts WHERE pub_ok < 10
  UNION ALL
  SELECT 'presentation_rls_count=' || pres_ok::text || ' (esperado >= 2)' FROM v03_counts WHERE pres_ok < 2
)
SELECT 'V03|FAIL|' || msg FROM v03_violations
UNION ALL
SELECT 'V03|PASS|public=' || pub_ok::text || '/10 e presentation=' || pres_ok::text || '/2 tabelas com ENABLE + FORCE ROW LEVEL SECURITY.'
FROM v03_counts
WHERE NOT EXISTS (SELECT 1 FROM v03_violations);

-- V04: Policies mínimas e ausência de policies permissivas
WITH v04_counts AS (
  SELECT
    count(*) FILTER (WHERE schemaname = 'public') AS pub_cnt,
    count(*) FILTER (WHERE schemaname = 'presentation') AS pres_cnt
  FROM pg_catalog.pg_policies
),
v04_violations AS (
  SELECT schemaname || '.' || tablename || ':' || policyname
         || '|roles=' || roles::text
         || '|qual=' || COALESCE(qual, '<NULL>')
         || '|with_check=' || COALESCE(with_check, '<NULL>') AS msg
  FROM pg_catalog.pg_policies
  WHERE schemaname IN ('public', 'presentation', 'fc_sec')
    AND (
      'public' = ANY(roles::text[])
      OR lower(regexp_replace(COALESCE(qual, ''), '[[:space:]()]+', '', 'g')) IN ('true', '1=1')
      OR lower(regexp_replace(COALESCE(with_check, ''), '[[:space:]()]+', '', 'g')) IN ('true', '1=1')
    )
  UNION ALL
  SELECT 'public_policies=' || pub_cnt::text || ' (esperado >= 40)' FROM v04_counts WHERE pub_cnt < 40
  UNION ALL
  SELECT 'presentation_policies=' || pres_cnt::text || ' (esperado >= 8)' FROM v04_counts WHERE pres_cnt < 8
)
SELECT 'V04|FAIL|' || msg FROM v04_violations
UNION ALL
SELECT 'V04|PASS|public=' || pub_cnt::text || ' (>=40) e presentation=' || pres_cnt::text || ' (>=8) policies; zero true/public.'
FROM v04_counts
WHERE NOT EXISTS (SELECT 1 FROM v04_violations);

-- V05: Ownership seguro (cz_fc_owner)
WITH v05_violations AS (
  SELECT CASE c.relkind
           WHEN 'r' THEN 'table' WHEN 'p' THEN 'partitioned_table' WHEN 'v' THEN 'view'
           WHEN 'm' THEN 'matview' WHEN 'S' THEN 'sequence' WHEN 'f' THEN 'foreign_table'
           ELSE c.relkind::text
         END || '|' || n.nspname || '.' || c.relname || '|owner=' || pg_catalog.pg_get_userbyid(c.relowner) AS msg
  FROM pg_catalog.pg_class c
  JOIN pg_catalog.pg_namespace n ON n.oid = c.relnamespace
  WHERE n.nspname IN ('public', 'fc_sec', 'presentation')
    AND c.relkind IN ('r', 'p', 'v', 'm', 'S', 'f')
    AND NOT EXISTS (
      SELECT 1 FROM pg_catalog.pg_depend d
      WHERE d.classid = 'pg_catalog.pg_class'::regclass AND d.objid = c.oid AND d.deptype = 'e'
    )
    AND pg_catalog.pg_get_userbyid(c.relowner) <> 'cz_fc_owner'
  UNION ALL
  SELECT 'function|' || n.nspname || '.' || p.proname || '(' || pg_catalog.pg_get_function_identity_arguments(p.oid)
         || ')|owner=' || pg_catalog.pg_get_userbyid(p.proowner) AS msg
  FROM pg_catalog.pg_proc p
  JOIN pg_catalog.pg_namespace n ON n.oid = p.pronamespace
  WHERE n.nspname IN ('public', 'fc_sec', 'presentation')
    AND NOT EXISTS (
      SELECT 1 FROM pg_catalog.pg_depend d
      WHERE d.classid = 'pg_catalog.pg_proc'::regclass AND d.objid = p.oid AND d.deptype = 'e'
    )
    AND pg_catalog.pg_get_userbyid(p.proowner) <> 'cz_fc_owner'
  UNION ALL
  SELECT 'schema|' || n.nspname || '|owner=' || pg_catalog.pg_get_userbyid(n.nspowner) AS msg
  FROM pg_catalog.pg_namespace n
  WHERE n.nspname IN ('fc_sec', 'presentation')
    AND pg_catalog.pg_get_userbyid(n.nspowner) <> 'cz_fc_owner'
)
SELECT 'V05|FAIL|' || msg FROM v05_violations ORDER BY 1;
SELECT 'V05|PASS|Todas as tabelas, sequências, funções próprias e schemas fc_sec/presentation pertencem a cz_fc_owner.'
WHERE NOT EXISTS (
  SELECT 1 FROM pg_catalog.pg_class c JOIN pg_catalog.pg_namespace n ON n.oid = c.relnamespace
  WHERE n.nspname IN ('public', 'fc_sec', 'presentation') AND c.relkind IN ('r','p','v','m','S','f')
    AND NOT EXISTS (SELECT 1 FROM pg_catalog.pg_depend d WHERE d.classid = 'pg_catalog.pg_class'::regclass AND d.objid = c.oid AND d.deptype = 'e')
    AND pg_catalog.pg_get_userbyid(c.relowner) <> 'cz_fc_owner'
  UNION ALL
  SELECT 1 FROM pg_catalog.pg_proc p JOIN pg_catalog.pg_namespace n ON n.oid = p.pronamespace
  WHERE n.nspname IN ('public', 'fc_sec', 'presentation')
    AND NOT EXISTS (SELECT 1 FROM pg_catalog.pg_depend d WHERE d.classid = 'pg_catalog.pg_proc'::regclass AND d.objid = p.oid AND d.deptype = 'e')
    AND pg_catalog.pg_get_userbyid(p.proowner) <> 'cz_fc_owner'
  UNION ALL
  SELECT 1 FROM pg_catalog.pg_namespace n WHERE n.nspname IN ('fc_sec', 'presentation') AND pg_catalog.pg_get_userbyid(n.nspowner) <> 'cz_fc_owner'
);

-- V06: SECURITY DEFINER & search_path=''
WITH own_funcs AS (
  SELECT
    n.nspname || '.' || p.proname || '(' || pg_catalog.pg_get_function_identity_arguments(p.oid) || ')' AS sig,
    p.prosecdef,
    EXISTS (
      SELECT 1 FROM unnest(COALESCE(p.proconfig, ARRAY[]::text[])) AS cfg
      WHERE cfg IN ('search_path=""', 'search_path=')
    ) AS has_empty_sp,
    COALESCE(array_to_string(p.proconfig, ','), '<NULL>') AS cfg_str
  FROM pg_catalog.pg_proc p
  JOIN pg_catalog.pg_namespace n ON n.oid = p.pronamespace
  WHERE n.nspname IN ('public', 'fc_sec', 'presentation')
    AND NOT EXISTS (
      SELECT 1 FROM pg_catalog.pg_depend d
      WHERE d.classid = 'pg_catalog.pg_proc'::regclass AND d.objid = p.oid AND d.deptype = 'e'
    )
),
v06_violations AS (
  SELECT sig || '|secdef=' || prosecdef::text || '|empty_sp=' || has_empty_sp::text || '|proconfig=' || cfg_str AS msg
  FROM own_funcs
  WHERE prosecdef OR NOT has_empty_sp
  UNION ALL
  SELECT 'nenhuma_funcao_propria_encontrada' WHERE NOT EXISTS (SELECT 1 FROM own_funcs)
)
SELECT 'V06|FAIL|' || msg FROM v06_violations
UNION ALL
SELECT 'V06|PASS|' || (SELECT count(*)::text FROM own_funcs) || ' funções próprias inventariadas; zero SECURITY DEFINER e todas com search_path=''''.'
WHERE NOT EXISTS (SELECT 1 FROM v06_violations)
UNION ALL
SELECT 'V06|INFO|' || sig || '|secdef=' || prosecdef::text || '|empty_sp=' || has_empty_sp::text || '|proconfig=' || cfg_str
FROM own_funcs
WHERE NOT EXISTS (SELECT 1 FROM v06_violations);

-- V07: Schemas e bloqueio de PUBLIC
WITH v07_violations AS (
  SELECT 'schema|' || n.nspname || '|' || a.privilege_type AS msg
  FROM pg_catalog.pg_namespace n
  CROSS JOIN LATERAL pg_catalog.aclexplode(COALESCE(n.nspacl, pg_catalog.acldefault('n', n.nspowner))) AS a
  WHERE n.nspname IN ('public', 'fc_sec', 'presentation')
    AND a.grantee = 0
    AND ((n.nspname = 'public' AND a.privilege_type = 'CREATE') OR n.nspname IN ('fc_sec', 'presentation'))
  UNION ALL
  SELECT 'role_table_grants|' || t.table_schema || '.' || t.table_name || '|' || t.privilege_type AS msg
  FROM information_schema.role_table_grants t
  JOIN pg_catalog.pg_namespace n ON n.nspname = t.table_schema
  JOIN pg_catalog.pg_class c ON c.relnamespace = n.oid AND c.relname = t.table_name
  WHERE t.table_schema IN ('public', 'fc_sec', 'presentation')
    AND t.grantee = 'PUBLIC'
    AND NOT EXISTS (
      SELECT 1 FROM pg_catalog.pg_depend d
      WHERE d.classid = 'pg_catalog.pg_class'::regclass AND d.objid = c.oid AND d.deptype = 'e'
    )
  UNION ALL
  SELECT 'relacl_' || c.relkind || '|' || n.nspname || '.' || c.relname || '|' || a.privilege_type AS msg
  FROM pg_catalog.pg_class c
  JOIN pg_catalog.pg_namespace n ON n.oid = c.relnamespace
  CROSS JOIN LATERAL pg_catalog.aclexplode(COALESCE(c.relacl, pg_catalog.acldefault(
    CASE WHEN c.relkind = 'S' THEN 'S'::"char" ELSE 'r'::"char" END, c.relowner
  ))) AS a
  WHERE n.nspname IN ('public', 'fc_sec', 'presentation')
    AND c.relkind IN ('r', 'p', 'v', 'm', 'S', 'f')
    AND a.grantee = 0
    AND NOT EXISTS (
      SELECT 1 FROM pg_catalog.pg_depend d
      WHERE d.classid = 'pg_catalog.pg_class'::regclass AND d.objid = c.oid AND d.deptype = 'e'
    )
  UNION ALL
  SELECT 'func_acl|' || n.nspname || '.' || p.proname || '|' || a.privilege_type AS msg
  FROM pg_catalog.pg_proc p
  JOIN pg_catalog.pg_namespace n ON n.oid = p.pronamespace
  CROSS JOIN LATERAL pg_catalog.aclexplode(COALESCE(p.proacl, pg_catalog.acldefault('f', p.proowner))) AS a
  WHERE n.nspname IN ('public', 'fc_sec', 'presentation')
    AND a.grantee = 0
    AND NOT EXISTS (
      SELECT 1 FROM pg_catalog.pg_depend d
      WHERE d.classid = 'pg_catalog.pg_proc'::regclass AND d.objid = p.oid AND d.deptype = 'e'
    )
    AND (
      p.proacl IS NOT NULL
      OR (p.prorettype <> 'pg_catalog.trigger'::regtype
          AND EXISTS (SELECT 1 FROM pg_catalog.aclexplode(COALESCE(n.nspacl, pg_catalog.acldefault('n', n.nspowner))) na
                      WHERE na.grantee = 0 AND na.privilege_type = 'USAGE'))
    )
)
SELECT 'V07|FAIL|' || msg FROM v07_violations
UNION ALL
SELECT 'V07|PASS|PUBLIC sem CREATE em public, sem acesso a fc_sec/presentation e sem privilégios em tabelas/sequências/funções.'
WHERE NOT EXISTS (SELECT 1 FROM v07_violations);

-- V08: ALTER DEFAULT PRIVILEGES
WITH expected AS (
  SELECT r.oid AS role_oid, r.rolname, n.oid AS nsp_oid, n.nspname, t.objtype, t.label
  FROM (VALUES ('cz_fc_owner'), ('cz_fc_migrator')) er(rolname)
  JOIN pg_catalog.pg_roles r ON r.rolname = er.rolname
  CROSS JOIN (VALUES ('public'), ('fc_sec'), ('presentation')) es(nspname)
  JOIN pg_catalog.pg_namespace n ON n.nspname = es.nspname
  CROSS JOIN (VALUES ('r'::"char", 'TABLES'), ('S'::"char", 'SEQUENCES'), ('f'::"char", 'FUNCTIONS')) t(objtype, label)
),
v08_present AS (
  SELECT count(*) AS cnt
  FROM pg_catalog.pg_default_acl da
  JOIN pg_catalog.pg_roles r ON r.oid = da.defaclrole
  JOIN pg_catalog.pg_namespace n ON n.oid = da.defaclnamespace
  WHERE r.rolname IN ('cz_fc_owner', 'cz_fc_migrator')
    AND n.nspname IN ('public', 'fc_sec', 'presentation')
    AND da.defaclobjtype IN ('r', 'S', 'f')
),
v08_violations AS (
  SELECT CASE
           WHEN da.oid IS NULL THEN 'MISSING_DEFAULT_ACL|' || e.rolname || '|' || e.nspname || '|' || e.label
           WHEN EXISTS (SELECT 1 FROM pg_catalog.aclexplode(da.defaclacl) a WHERE a.grantee = 0)
             THEN 'PUBLIC_PRESENT_IN_DEFAULT_ACL|' || e.rolname || '|' || e.nspname || '|' || e.label
           ELSE NULL
         END AS msg
  FROM expected e
  LEFT JOIN pg_catalog.pg_default_acl da
    ON da.defaclrole = e.role_oid AND da.defaclnamespace = e.nsp_oid AND da.defaclobjtype = e.objtype
)
SELECT 'V08|FAIL|' || msg FROM v08_violations WHERE msg IS NOT NULL
UNION ALL
SELECT 'V08|FAIL|pg_default_acl_insuficiente=' || cnt::text FROM v08_present WHERE cnt < 18
UNION ALL
SELECT 'V08|PASS|' || cnt::text || ' entradas em pg_default_acl para cz_fc_owner/cz_fc_migrator revogando PUBLIC.'
FROM v08_present
WHERE cnt >= 18 AND NOT EXISTS (SELECT 1 FROM v08_violations WHERE msg IS NOT NULL);

-- V09: Views, Matviews e Foreign Tables em schemas de usuário
WITH v09_inv AS (
  SELECT 'view' AS kind, v.schemaname || '.' || v.viewname AS obj,
         COALESCE('security_invoker=true' = ANY(c.reloptions), false) AS invoker_ok
  FROM pg_catalog.pg_views v
  JOIN pg_catalog.pg_namespace n ON n.nspname = v.schemaname
  JOIN pg_catalog.pg_class c ON c.relnamespace = n.oid AND c.relname = v.viewname AND c.relkind = 'v'
  WHERE v.schemaname NOT IN ('pg_catalog', 'information_schema')
    AND v.schemaname NOT LIKE 'pg_toast%' AND v.schemaname NOT LIKE 'pg_temp%'
    AND NOT EXISTS (SELECT 1 FROM pg_catalog.pg_depend d WHERE d.classid = 'pg_catalog.pg_class'::regclass AND d.objid = c.oid AND d.deptype = 'e')
  UNION ALL
  SELECT 'matview', m.schemaname || '.' || m.matviewname, false
  FROM pg_catalog.pg_matviews m
  JOIN pg_catalog.pg_namespace n ON n.nspname = m.schemaname
  JOIN pg_catalog.pg_class c ON c.relnamespace = n.oid AND c.relname = m.matviewname AND c.relkind = 'm'
  WHERE m.schemaname NOT IN ('pg_catalog', 'information_schema')
    AND m.schemaname NOT LIKE 'pg_toast%' AND m.schemaname NOT LIKE 'pg_temp%'
    AND NOT EXISTS (SELECT 1 FROM pg_catalog.pg_depend d WHERE d.classid = 'pg_catalog.pg_class'::regclass AND d.objid = c.oid AND d.deptype = 'e')
  UNION ALL
  SELECT 'foreign_table', n.nspname || '.' || c.relname, false
  FROM pg_catalog.pg_foreign_table ft
  JOIN pg_catalog.pg_class c ON c.oid = ft.ftrelid
  JOIN pg_catalog.pg_namespace n ON n.oid = c.relnamespace
  WHERE n.nspname NOT IN ('pg_catalog', 'information_schema')
    AND n.nspname NOT LIKE 'pg_toast%' AND n.nspname NOT LIKE 'pg_temp%'
),
v09_violations AS (
  SELECT kind || '|' || obj || '|security_invoker=' || invoker_ok::text AS msg
  FROM v09_inv
  WHERE NOT invoker_ok OR kind <> 'view'
)
SELECT 'V09|FAIL|' || msg FROM v09_violations
UNION ALL
SELECT 'V09|PASS|Inventário em schemas de usuário: ' || (SELECT count(*)::text FROM v09_inv)
       || ' objeto(s); zero view sem security_invoker, zero matview, zero foreign_table.'
WHERE NOT EXISTS (SELECT 1 FROM v09_violations)
UNION ALL
SELECT 'V09|INFO|' || kind || '|' || obj || '|security_invoker=' || invoker_ok::text
FROM v09_inv
WHERE NOT EXISTS (SELECT 1 FROM v09_violations);

-- V10: Privilégios perigosos (TRUNCATE/TRIGGER/REFERENCES) em roles operacionais
WITH v10_violations AS (
  SELECT grantee || '|' || table_schema || '.' || table_name || '|' || privilege_type AS msg
  FROM information_schema.role_table_grants
  WHERE grantee IN ('cz_fc_runtime','cz_fc_auditor','cz_fc_reconciler','cz_fc_readonly','cz_fc_backup','cz_fc_monitor')
    AND privilege_type IN ('TRUNCATE', 'TRIGGER', 'REFERENCES')
  UNION
  SELECT r.rolname || '|' || n.nspname || '.' || c.relname || '|' || a.privilege_type AS msg
  FROM pg_catalog.pg_class c
  JOIN pg_catalog.pg_namespace n ON n.oid = c.relnamespace
  CROSS JOIN LATERAL pg_catalog.aclexplode(COALESCE(c.relacl, ARRAY[]::aclitem[])) AS a
  JOIN pg_catalog.pg_roles r ON r.oid = a.grantee
  WHERE r.rolname IN ('cz_fc_runtime','cz_fc_auditor','cz_fc_reconciler','cz_fc_readonly','cz_fc_backup','cz_fc_monitor')
    AND a.privilege_type IN ('TRUNCATE', 'TRIGGER', 'REFERENCES')
)
SELECT 'V10|FAIL|' || msg FROM v10_violations
UNION ALL
SELECT 'V10|PASS|Zero TRUNCATE, TRIGGER ou REFERENCES concedidos às 6 roles operacionais.'
WHERE NOT EXISTS (SELECT 1 FROM v10_violations);
