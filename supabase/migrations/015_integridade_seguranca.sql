-- Integridade, autorização transacional e consultas agregadas.

-- Corrige valores históricos antes de impor os invariantes.
UPDATE promos SET loja = CASE regexp_replace(lower(unaccent(loja)), '[^a-z0-9]+', '', 'g')
  WHEN 'mercadolivre' THEN 'mercado-livre'
  WHEN 'amazon' THEN 'amazon'
  WHEN 'shopee' THEN 'shopee'
  WHEN 'magalu' THEN 'magalu'
  WHEN 'magazineluiza' THEN 'magalu'
  WHEN 'americanas' THEN 'americanas'
  WHEN 'casasbahia' THEN 'casas-bahia'
  WHEN 'aliexpress' THEN 'aliexpress'
  WHEN 'kabum' THEN 'kabum'
  WHEN 'pontofrio' THEN 'ponto'
  WHEN 'ponto' THEN 'ponto'
  WHEN 'netshoes' THEN 'netshoes'
  WHEN 'carrefour' THEN 'carrefour'
  ELSE 'outros' END;

ALTER TABLE promos DROP CONSTRAINT IF EXISTS promos_titulo_valido;
ALTER TABLE promos ADD CONSTRAINT promos_titulo_valido CHECK (char_length(btrim(titulo)) BETWEEN 1 AND 200);
ALTER TABLE promos DROP CONSTRAINT IF EXISTS promos_precos_validos;
ALTER TABLE promos ADD CONSTRAINT promos_precos_validos CHECK (
  preco_promo > 0 AND preco_promo <= 9999999.99
  AND (preco_original IS NULL OR (preco_original > 0 AND preco_original >= preco_promo))
);
ALTER TABLE promos DROP CONSTRAINT IF EXISTS promos_urls_http;
ALTER TABLE promos ADD CONSTRAINT promos_urls_http CHECK (
  link_afiliado ~* '^https?://' AND (imagem_url IS NULL OR imagem_url ~* '^https?://')
  AND (link_afiliado_manual IS NULL OR link_afiliado_manual ~* '^https?://')
);
ALTER TABLE promos DROP CONSTRAINT IF EXISTS promos_status_ativo_coerente;
ALTER TABLE promos ADD CONSTRAINT promos_status_ativo_coerente CHECK (ativo = (status = 'ativo'));

DROP POLICY IF EXISTS "Promos visíveis publicamente" ON promos;
DROP POLICY IF EXISTS "promos_select_ativas" ON promos;
DROP POLICY IF EXISTS "promos_leitura_publica" ON promos;
CREATE POLICY "promos_leitura_publica" ON promos FOR SELECT USING (
  ativo = TRUE AND status = 'ativo' AND (expira_em IS NULL OR expira_em > now())
);

-- Toda escrita passa pelas APIs autenticadas; clientes não podem falsificar
-- user_id, nome, avatar ou contadores chamando o REST do Supabase diretamente.
DROP POLICY IF EXISTS "users podem denunciar" ON denuncias;
DROP POLICY IF EXISTS "users autenticados comentam" ON comentarios;
DROP POLICY IF EXISTS "users deletam próprios comentários" ON comentarios;
DROP POLICY IF EXISTS "votos_insert_auth" ON votos;
DROP POLICY IF EXISTS "votos_update_auth" ON votos;
DROP POLICY IF EXISTS "votos_delete_auth" ON votos;
DROP POLICY IF EXISTS "favoritos_insert_own" ON favoritos;
DROP POLICY IF EXISTS "favoritos_delete_own" ON favoritos;
DROP POLICY IF EXISTS "alertas_insert_own" ON alertas_keyword;
DROP POLICY IF EXISTS "alertas_delete_own" ON alertas_keyword;
DROP POLICY IF EXISTS "notificacoes_update_own" ON notificacoes;

DROP VIEW IF EXISTS promos_hot;
CREATE VIEW promos_hot WITH (security_invoker = on) AS
SELECT *, criado_em > now() - interval '24 hours' AS is_nova, cliques > 50 AS is_hot
FROM promos
WHERE ativo = TRUE AND status = 'ativo' AND (expira_em IS NULL OR expira_em > now())
ORDER BY (cliques * 0.7 + extract(epoch FROM (now() - criado_em)) / -3600 * 0.3) DESC;

DROP FUNCTION IF EXISTS incrementar_cliques(uuid);
CREATE FUNCTION incrementar_cliques(promo_id uuid)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  UPDATE promos SET cliques = cliques + 1
  WHERE id = promo_id AND ativo = TRUE AND status = 'ativo'
    AND (expira_em IS NULL OR expira_em > now());
  RETURN FOUND;
END; $$;
REVOKE ALL ON FUNCTION incrementar_cliques(uuid) FROM PUBLIC, anon, authenticated;

CREATE TABLE IF NOT EXISTS rate_limits (
  chave_hash text NOT NULL,
  escopo text NOT NULL,
  janela_inicio timestamptz NOT NULL,
  contador integer NOT NULL DEFAULT 1,
  expira_em timestamptz NOT NULL,
  PRIMARY KEY (chave_hash, escopo, janela_inicio)
);
ALTER TABLE rate_limits ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON rate_limits FROM PUBLIC, anon, authenticated;
CREATE INDEX IF NOT EXISTS rate_limits_expira_idx ON rate_limits(expira_em);

CREATE OR REPLACE FUNCTION consumir_rate_limit(
  p_chave_hash text, p_escopo text, p_limite integer, p_janela_segundos integer
) RETURNS TABLE(permitido boolean, retry_after integer)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_inicio timestamptz;
  v_contador integer;
BEGIN
  IF p_limite < 1 OR p_janela_segundos < 1 OR length(p_chave_hash) <> 64 THEN
    RAISE EXCEPTION 'parâmetros inválidos';
  END IF;
  v_inicio := to_timestamp(floor(extract(epoch FROM now()) / p_janela_segundos) * p_janela_segundos);
  INSERT INTO rate_limits(chave_hash, escopo, janela_inicio, contador, expira_em)
  VALUES (p_chave_hash, left(p_escopo, 60), v_inicio, 1, v_inicio + make_interval(secs => p_janela_segundos))
  ON CONFLICT (chave_hash, escopo, janela_inicio) DO UPDATE
    SET contador = rate_limits.contador + 1
  RETURNING contador INTO v_contador;
  permitido := v_contador <= p_limite;
  retry_after := greatest(1, ceil(extract(epoch FROM (v_inicio + make_interval(secs => p_janela_segundos) - now())))::integer);
  RETURN NEXT;
END; $$;
REVOKE ALL ON FUNCTION consumir_rate_limit(text,text,integer,integer) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION definir_voto(p_user uuid, p_promo uuid, p_tipo text)
RETURNS TABLE(quente bigint, frio bigint, voto text)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF p_tipo IS NOT NULL AND p_tipo NOT IN ('quente','frio') THEN RAISE EXCEPTION 'voto inválido'; END IF;
  IF NOT EXISTS (SELECT 1 FROM promos WHERE id=p_promo AND ativo AND status='ativo' AND (expira_em IS NULL OR expira_em>now())) THEN
    RAISE EXCEPTION 'promo indisponível';
  END IF;
  IF p_tipo IS NULL THEN
    DELETE FROM votos WHERE user_id=p_user AND promo_id=p_promo;
  ELSE
    INSERT INTO votos(user_id,promo_id,tipo) VALUES(p_user,p_promo,p_tipo)
    ON CONFLICT(user_id,promo_id) DO UPDATE SET tipo=excluded.tipo;
  END IF;
  RETURN QUERY SELECT count(*) FILTER(WHERE v.tipo='quente'), count(*) FILTER(WHERE v.tipo='frio'), p_tipo FROM votos v WHERE v.promo_id=p_promo;
END; $$;
REVOKE ALL ON FUNCTION definir_voto(uuid,uuid,text) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION definir_favorito(p_user uuid, p_promo uuid, p_salvo boolean)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF p_salvo THEN
    IF NOT EXISTS (SELECT 1 FROM promos WHERE id=p_promo AND ativo AND status='ativo' AND (expira_em IS NULL OR expira_em>now())) THEN
      RAISE EXCEPTION 'promo indisponível';
    END IF;
    INSERT INTO favoritos(user_id,promo_id) VALUES(p_user,p_promo) ON CONFLICT DO NOTHING;
  ELSE
    DELETE FROM favoritos WHERE user_id=p_user AND promo_id=p_promo;
  END IF;
  RETURN p_salvo;
END; $$;
REVOKE ALL ON FUNCTION definir_favorito(uuid,uuid,boolean) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION denunciar_promo(p_user uuid, p_promo uuid)
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_total integer;
BEGIN
  INSERT INTO denuncias(user_id,promo_id) VALUES(p_user,p_promo) ON CONFLICT DO NOTHING;
  SELECT count(*)::integer INTO v_total FROM denuncias WHERE promo_id=p_promo;
  UPDATE promos SET denuncias=v_total,
    ativo=CASE WHEN v_total>=5 THEN false ELSE ativo END,
    status=CASE WHEN v_total>=5 THEN 'rejeitado' ELSE status END
  WHERE id=p_promo;
  RETURN v_total;
END; $$;
REVOKE ALL ON FUNCTION denunciar_promo(uuid,uuid) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION contagens_engajamento(p_promos uuid[], p_user uuid DEFAULT NULL)
RETURNS TABLE(promo_id uuid, quente bigint, frio bigint, favoritos bigint, meu_voto text, salvo boolean)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT p.id,
    count(DISTINCT v.user_id) FILTER(WHERE v.tipo='quente'),
    count(DISTINCT v.user_id) FILTER(WHERE v.tipo='frio'),
    count(DISTINCT f.user_id),
    max(v.tipo) FILTER(WHERE v.user_id=p_user),
    coalesce(bool_or(f.user_id=p_user),false)
  FROM unnest(p_promos) p(id)
  LEFT JOIN votos v ON v.promo_id=p.id
  LEFT JOIN favoritos f ON f.promo_id=p.id
  GROUP BY p.id;
$$;
REVOKE ALL ON FUNCTION contagens_engajamento(uuid[],uuid) FROM PUBLIC, anon, authenticated;

-- Alertas curtos, normalizados, sem duplicata por caixa/acento e no máximo 20 por pessoa.
UPDATE alertas_keyword SET termo=btrim(termo);
DELETE FROM alertas_keyword a USING alertas_keyword b
WHERE a.user_id=b.user_id AND a.id>b.id AND normalizar_txt(a.termo)=normalizar_txt(b.termo);
CREATE UNIQUE INDEX IF NOT EXISTS alertas_keyword_normalizado_idx ON alertas_keyword(user_id, normalizar_txt(termo));
ALTER TABLE alertas_keyword DROP CONSTRAINT IF EXISTS alertas_termo_valido;
ALTER TABLE alertas_keyword ADD CONSTRAINT alertas_termo_valido CHECK(char_length(btrim(termo)) BETWEEN 2 AND 60);

CREATE OR REPLACE FUNCTION validar_limite_alertas() RETURNS trigger
LANGUAGE plpgsql SET search_path=public AS $$
BEGIN
  NEW.termo := btrim(NEW.termo);
  IF (SELECT count(*) FROM alertas_keyword WHERE user_id=NEW.user_id) >= 20 THEN
    RAISE EXCEPTION 'limite de 20 alertas atingido';
  END IF;
  RETURN NEW;
END; $$;
DROP TRIGGER IF EXISTS limite_alertas ON alertas_keyword;
CREATE TRIGGER limite_alertas BEFORE INSERT ON alertas_keyword FOR EACH ROW EXECUTE FUNCTION validar_limite_alertas();

CREATE INDEX IF NOT EXISTS historico_precos_latest_idx ON historico_precos(promo_id, registrado_em DESC);

CREATE OR REPLACE FUNCTION estatisticas_historico(p_promo uuid)
RETURNS TABLE(menor numeric, maior numeric, atual numeric, menor_em timestamptz)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
  SELECT min(preco_promo), max(preco_promo),
    (array_agg(preco_promo ORDER BY registrado_em DESC))[1],
    (array_agg(registrado_em ORDER BY preco_promo ASC, registrado_em ASC))[1]
  FROM historico_precos WHERE promo_id=p_promo;
$$;
REVOKE ALL ON FUNCTION estatisticas_historico(uuid) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION ranking_usuarios(p_limite integer DEFAULT 50)
RETURNS TABLE(user_id uuid, nome text, avatar_url text, xp_total integer, promos_aprovadas bigint)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
  SELECT pf.user_id, pf.nome, pf.avatar_url, pf.xp_total,
    count(p.id) FILTER(WHERE p.status='ativo') AS promos_aprovadas
  FROM perfis pf LEFT JOIN promos p ON p.enviado_por=pf.user_id
  WHERE pf.xp_total>0 GROUP BY pf.user_id,pf.nome,pf.avatar_url,pf.xp_total
  ORDER BY pf.xp_total DESC LIMIT least(greatest(p_limite,1),100);
$$;
REVOKE ALL ON FUNCTION ranking_usuarios(integer) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION estatisticas_admin()
RETURNS TABLE(total bigint, ativas bigint, bot bigint, cliques numeric)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
  SELECT count(*), count(*) FILTER(WHERE ativo AND status='ativo'),
    count(*) FILTER(WHERE origem='whatsapp_bot'), coalesce(sum(cliques),0)
  FROM promos;
$$;
REVOKE ALL ON FUNCTION estatisticas_admin() FROM PUBLIC, anon, authenticated;

-- Limpeza pode ser executada pelo cron de manutenção.
CREATE OR REPLACE FUNCTION limpar_rate_limits() RETURNS bigint
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE v_total bigint;
BEGIN DELETE FROM rate_limits WHERE expira_em < now(); GET DIAGNOSTICS v_total=ROW_COUNT; RETURN v_total; END; $$;
REVOKE ALL ON FUNCTION limpar_rate_limits() FROM PUBLIC, anon, authenticated;
