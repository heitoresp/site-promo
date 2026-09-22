# Análise do projeto ApenasPromo

Data: 21/09/2026. Escopo: código local, configurações, schema e migrations versionadas, build de produção, auditoria npm, reproduções isoladas e inspeção do feed no navegador.

O projeto já reúne os principais fluxos de uma comunidade de ofertas: publicação por bot/admin, submissão com aprovação, votos, favoritos, comentários, ranking, alertas e links de afiliados. A organização por rotas e bibliotecas é compreensível, mas há falhas de autorização, tratamento de conteúdo e consistência que devem ser corrigidas antes de ampliar sua exposição pública.

Foram registrados **23 achados**, separados das melhorias complementares. A prioridade mais urgente é impedir operações administrativas por usuários comuns. Em seguida vêm a injeção de conteúdo no HTML, as requisições a URLs internas, a atualização das dependências e a reprodução confiável do banco.

## O que foi validado

| Verificação | Resultado | Limite da evidência |
|---|---|---|
| `npm run build` | Passou: compilação, tipos e geração das páginas | Build não valida schema, RLS nem regras de negócio |
| `npm run lint` | Não executou análise; abriu a configuração inicial do ESLint e encerrou com código 1 | Não existe configuração de lint versionada |
| `npm audit --json` | 7 pacotes sinalizados: 1 crítico, 5 altos e 1 baixo | Contagem por pacote; aplicabilidade depende do uso e ambiente |
| Autorização das rotas administrativas | Usuário comum simulado obteve HTTP 200 em DELETE e PATCH; ambas chegaram à operação de escrita simulada | Nenhuma exclusão ou alteração foi enviada ao banco |
| Validação de URLs do preview | Loopback e rede privada IPv6 foram aceitos | Testou-se a função; não foram acessados serviços internos |
| Validação da submissão | Título em branco, preço negativo e protocolo `javascript:` chegaram ao insert simulado com HTTP 201 | Banco substituído por stub |
| Renderização do JSON-LD | Um título contendo fechamento de `script` produziu outro elemento `script` literal no HTML | Renderização isolada; conteúdo não foi publicado |
| Falha no banco ao votar | Falha simulada em todas as queries ainda produziu HTTP 200 com `voto: quente` | Banco substituído por stub |
| Login administrativo | GET local de `/admin/login` sem sessão retornou HTTP 307 para `/` | Confirmado no servidor de produção local |
| Cache do ranking | Build marcou `/ranking` como estático; manifesto registra `initialRevalidateSeconds: false`; HTTP retornou cache HIT | Evidência do build local |
| Paginação da API | `limite=0` e `limite=abc`: HTTP 200 com metadados nulos; `limite=-1`: HTTP 500 | Consultas de leitura pelo servidor local |
| Lojas no catálogo consultado | 9 ofertas distribuídas entre `Mercado Livre`, `mercado-livre`, `Amazon`, `amazon`, `Shopee`, `shopee` | Retrato dos dados na revisão |
| Navegador | Feed desktop carregou conteúdo e imagens | Sem sessão autenticada, teste móvel completo ou medição Lighthouse |

As primeiras tentativas de build e acesso ao banco falharam por restrição de rede do ambiente (`EACCES`). O build e a leitura do feed funcionaram quando executados com o acesso necessário; essas falhas iniciais não foram classificadas como defeitos do projeto.

Não foram alterados o código da aplicação, as dependências ou os registros do banco. Os grants, as policies efetivamente instaladas, as variáveis da Vercel e o histórico real dos crons não foram inspecionados. Achados de SQL descrevem o comportamento dos arquivos versionados; diferenças de produção precisam ser verificadas.

## Achados prioritários

### 01 — Crítica: qualquer usuário autenticado pode excluir ou ativar promoções

**Evidência:** [rota administrativa][admin-route], linhas 5, 16 e 37. `getAuthenticatedUser()` só verifica a sessão. DELETE e PATCH usam em seguida o cliente `service_role`, sem consultar `ADMIN_EMAILS`. O middleware só cobre `/admin/:path*`; o layout administrativo não protege `/api/admin/...`.

**Impacto:** uma conta comum pode apagar ofertas e seus registros dependentes por cascata, desativar ofertas de terceiros e ativar sua própria submissão pendente. O retorno do PATCH ainda contém a linha inteira da promoção. A ativação indevida é especialmente relevante porque vários feeds não exigem `status = ativo`.

**Confirmação:** execução do código original com usuário comum e banco simulado retornou HTTP 200 e chamou delete/update.

**Correção:** criar uma função única `requireAdmin()` e aplicá-la a todas as rotas administrativas antes de instanciar o cliente de serviço. Validar o corpo do PATCH e restringir transições de status. Testar explicitamente visitante → 401, usuário comum → 403 e admin → operação permitida.

### 02 — Alta: conteúdo da promoção pode escapar do JSON-LD e injetar scripts

**Evidência:** [home][home-jsonld], linha 171, e [página da promoção][promo-jsonld], linhas 154 e 158. `JSON.stringify()` é passado diretamente a `dangerouslySetInnerHTML` com título/descrição de entrada externa.

**Impacto:** um texto contendo `</script>` encerra o elemento HTML apesar do tipo `application/ld+json`. Quando publicado, pode executar JavaScript na origem do site. A aprovação de conteúdo não é uma sanitização; o achado 01 também permite contornar a publicação normal.

**Confirmação:** renderização isolada preservou um segundo elemento `<script>` literal no HTML. Não houve teste de exploração no site público.

**Correção:** centralizar a serialização segura e escapar `<`, por exemplo `JSON.stringify(data).replace(/</g, '\\u003c')`, em todos os blocos JSON-LD. Adicionar um teste de renderização com fechamento de tag. É a abordagem documentada pelo [Next.js para JSON-LD](https://nextjs.org/docs/app/guides/json-ld).

### 03 — Alta: proteção SSRF do preview é contornável; cron não reutiliza proteção

**Evidência:** [validador do preview][preview], linha 19, e fetch na linha 318; [extração de preços][extract], linha 93.

**Problemas concretos:**

- `URL.hostname` conserva colchetes em IPv6. `http://[::1]`, `http://[fd00::1]` e IPv4 mapeado em IPv6 foram aceitos pela função.
- Validar só o texto do hostname não impede um domínio de resolver para IP privado.
- `redirect: follow` segue destinos intermediários sem validação.
- O cron busca diretamente o link persistido, sem a verificação do preview.
- `res.text()` lê a resposta inteira, sem limite explícito de bytes.

**Impacto:** requisições do servidor a serviços internos e consumo excessivo de recursos. O alcance depende da rede de hospedagem. O login exigido no preview reduz acesso anônimo, mas não torna URLs fornecidas pelo usuário confiáveis.

**Correção:** compartilhar um cliente de fetch seguro: protocolos permitidos, análise correta de IPv4/IPv6, validação de resolução DNS e de cada redirect, limite de redirects, tamanho, tempo e conteúdo. Para lojas conhecidas, preferir uma allowlist de hosts bem definida. Aplicar a mesma política ao cron e aos links cadastrados.

### 04 — Alta: framework e dependências com vulnerabilidades conhecidas

**Evidência:** [package.json][package], linha 17: Next.js `15.1.11`. Auditoria npm consultada nesta revisão:

| Pacote | Severidade reportada |
|---|---|
| next | Crítica |
| brace-expansion | Alta |
| js-yaml | Alta |
| nanoid | Alta |
| postcss | Alta |
| sharp | Alta |
| postcss-selector-parser | Baixa |

A versão instalada está na faixa afetada pelo [bypass de autorização em middleware](https://github.com/vercel/next.js/security/advisories/GHSA-f82v-jwr5-mffw). Esse aviso informa proteção automática na Vercel; além disso, o projeto possui checagens adicionais em layout e em várias APIs. Portanto, ele não prova sozinho acesso administrativo nesta implantação. O problema do achado 01 independe desse advisory.

Há também um [aviso crítico sobre processamento de AVIF pelo otimizador de imagens](https://github.com/vercel/next.js/security/advisories/GHSA-2xp9-vwfh-vxw4), com faixa que inclui a versão instalada. Sua exposição concreta depende do processamento de imagens e da hospedagem.

**Correção:** atualizar Next.js e `eslint-config-next` de forma coordenada, revisar React/React DOM e transitivas, e gerar novo lockfile. A auditoria sugeriu Next.js `15.5.25` como correção na linha 15 naquela consulta; confirmar novamente os advisories no momento da atualização. Evitar tratar `npm audit fix --force` como validação. Reexecutar build, auditoria e fluxos críticos após atualizar.

### 05 — Alta: banco não pode ser reconstruído fielmente a partir do repositório

**Evidência:** [schema base][schema]; [migration de temperatura][temperature-sql], linha 83; [rota de denúncias][report-route], atualização do contador.

O código exige `promos.temperatura` e `promos.denuncias`, mas nenhum SQL versionado cria essas colunas. A migration 003 cria a tabela `denuncias`, que é diferente do contador em `promos`. A 007 atualiza `temperatura` sem criá-la.

**Impacto:** um banco novo pode aceitar parte das migrations vazias e falhar quando as queries/triggers forem usados. Se houver registros durante o backfill da 007, o UPDATE referencia uma coluna inexistente. Publicação, feed, votação e denúncias ficam sujeitos a falhas após restauração ou criação de ambiente.

O [guia de setup][setup] instrui executar apenas `schema.sql` e não explica a sequência completa de migrations. Há ainda diferenças entre callbacks usados pelo login geral e o callback documentado.

**Correção:** recuperar todas as mudanças históricas, criar uma sequência reproduzível e testar restauração em banco descartável desde zero. Validar tabelas, colunas, triggers, grants, RLS e uma rodada de criação/voto/denúncia. Documentar também os passos externos de Auth e Realtime.

### 06 — Alta: visibilidade pública diverge entre RLS, feeds, detalhes e metadados

**Evidência:** [policy original][schema-policy], linha 132; [migration 005][status-sql], linha 22. A migration tenta apagar `Promos visíveis publicamente`, mas a policy original se chama `promos_leitura_publica`; ambas permanecem nos arquivos.

Uma policy permite `ativo` e validade; a outra permite `ativo` e status. Policies permissivas são combinadas por **OR**, conforme a [documentação do PostgreSQL](https://www.postgresql.org/docs/current/ddl-rowsecurity.html). Assim, a combinação não exige simultaneamente as três condições.

Além disso, home, listagem pública e página da promoção usam `service_role`: a RLS não corrige filtros omitidos nessas consultas. A página individual e o endpoint de clique verificam apenas `ativo`, sem expiração/status. A imagem Open Graph busca pelo ID sem filtro de publicação. Favoritos, perfil e sitemap também têm regras de expiração divergentes.

**Impacto:** ofertas vencidas podem continuar acessíveis e clicáveis; registros ativados incorretamente podem aparecer mesmo pendentes; metadados de submissões não públicas podem ser obtidos por quem conhece o ID.

**Correção:** definir uma regra única de publicação (`ativo`, status aprovado e validade), remover policies antigas pelo nome correto e aplicar essa regra em todas as leituras públicas. Se a decisão de produto for manter ofertas expiradas acessíveis, exibir claramente seu estado e desabilitar a compra, em vez de tratá-las como ofertas vigentes.

### 07 — Alta: página da promoção ignora o destino de afiliado calculado pelo servidor

**Evidência:** [PegarPromoButton][promo-button], linhas 13–19; [endpoint de clique][click-route], seleção de `link_afiliado_manual` e transformação do link.

O endpoint retorna o link manual, quando presente, ou a URL transformada. O botão da página individual só aguarda o fetch e abre a prop `link`, que vem de `promo.link_afiliado`. Ele descarta o JSON retornado.

**Impacto:** ofertas que dependem do link manual — como Mercado Livre — podem levar o visitante ao produto sem o rastreamento configurado. Links do bot que dependem de transformação no clique também perdem esse ajuste. O card usa outra implementação e se comporta de forma diferente.

**Correção:** unificar o fluxo de clique e consumir a URL validada do servidor. Tratar status não-2xx e promoções indisponíveis. Preferir navegação por link/redirect bem definido para evitar depender de `window.open()` depois de uma espera assíncrona, que pode sofrer bloqueio de pop-up.

### 08 — Média: lojas são persistidas ora como nome, ora como slug

**Evidência:** [submissão][submission], linha 49, usa `nomeDaLoja()` como valor persistido; [página de loja][store-page] filtra por slug.

**Confirmação:** entre as 9 ofertas públicas consultadas havia `Amazon` e `amazon`, `Shopee` e `shopee`, `Mercado Livre` e `mercado-livre`.

**Impacto:** uma consulta por `loja=amazon` não inclui a oferta com `loja=Amazon`. Páginas de loja e filtros mostram catálogo incompleto.

**Correção:** separar `loja_slug` de nome de exibição, normalizar em todos os pontos de entrada e migrar os valores existentes. Usar FK para o catálogo de lojas ou validação equivalente. Aplicar o mesmo princípio às categorias, cujos valores também estão duplicados entre banco, frontend e classificadores.

### 09 — Média: login administrativo redireciona quem precisa fazer login

**Evidência:** [layout administrativo][admin-layout], linhas 21–25. O layout protege também a página filha `/admin/login`.

**Confirmação:** GET sem sessão em `/admin/login` retornou 307 para `/`. O middleware permite a página de login, mas o layout a bloqueia depois.

**Impacto:** o acesso documentado ao painel não exibe o formulário para visitantes. O admin precisa descobrir o login geral antes de retornar ao painel.

**Correção:** separar a página de login das páginas protegidas, por exemplo com route groups/layouts distintos, mantendo a checagem de admin nas rotas privadas e nas APIs.

### 10 — Média: ranking de promoções fica congelado no build

**Evidência:** [página de ranking][ranking]. Não declara revalidação ou renderização dinâmica. O build gerou `/ranking` como estático e o manifesto confirmou `initialRevalidateSeconds: false`.

**Impacto:** novas ofertas, votos, cliques e expirações não atualizam a classificação renderizada até novo deploy/invalidação. A aba de usuários faz um fetch separado, criando atualizações diferentes dentro da mesma página.

**Correção:** definir atualização dinâmica ou revalidação curta e explícita. Se houver cache, invalidá-lo nas alterações relevantes e estabelecer o atraso aceitável de atualização.

### 11 — Média: Realtime não acompanha aprovação, edição e remoção, e ignora filtros

**Evidência:** [PromoFeedRealtime][realtime], linhas 33–43; [página de categoria][category-page], linha 76; [página de loja][store-page], linha 74.

- Escuta somente INSERT. Aprovar uma submissão é UPDATE; ela não entra ao vivo no feed.
- Edição de preço, desativação e exclusão não atualizam/removem cards já exibidos.
- O componente só conhece categoria. Busca, loja, faixa de preço e ordenação são ignoradas para novos eventos.
- A página dedicada de categoria nem passa a categoria ao componente; a de loja também não passa o filtro.
- Novos itens são sempre inseridos no início, mesmo numa ordenação por preço ou desconto.

**Correção:** preferir invalidar e buscar novamente a lista filtrada quando houver alteração relevante, ou implementar uma reconciliação completa com todos os filtros, ordenação, deduplicação e limite de itens. Tratar desconexão/erro de subscription.

### 12 — Alta: validação das entradas não protege as regras do domínio

**Evidência:** [submissão][submission], linhas 37–72; [API de ingestão][promos-api]; rotas administrativas de criar/editar.

**Confirmação:** `titulo: "   "`, `preco_promo: -1` e `link: "javascript:void(0)"` passaram pelo handler de submissão e chegaram ao insert simulado. O título foi transformado em string vazia. Valores de tipos inesperados também podem provocar exceções em `.trim()`/`.slice()`.

O schema não impõe preço positivo nem título não vazio. `preco_original` inconsistente pode produzir descontos sem sentido ou exceder o limite de `NUMERIC(5,2)` para o desconto gerado. A API de listagem também aceita limites inválidos, reproduzidos com 0, texto e -1.

**Correção:** validar o corpo como objeto, tipos, strings após trim, limites, números finitos/positivos, precisão monetária, datas e URLs HTTP(S). Centralizar um schema de entrada compartilhado e reforçar invariantes essenciais com CHECKs no banco. Responder 400/422 para entrada inválida. Validar também o segredo do bot na inicialização e rejeitar configuração vazia.

### 13 — Média: falhas de escrita são reportadas como sucesso; operações não são atômicas

**Evidência:** [votação][vote-route], linhas 62–93; [denúncias][report-route]; [clique][click-route]; crons; remoção de favoritos.

**Confirmação:** ao simular erro no banco, a votação retornou HTTP 200 com o voto solicitado. DELETE/UPDATE/INSERT de votos não verificam `error`. O contador de denúncias e os updates dos crons também descartam erros.

Voto/favorito usam leitura seguida de alteração; chamadas concorrentes podem disputar o mesmo estado. A denúncia é inserida antes do update do contador/arquivamento, permitindo persistência parcial. Isso é particularmente visível num banco em que a coluna `promos.denuncias` está ausente.

**Correção:** tratar cada erro, retornar estado persistido e registrar contexto operacional sem expor mensagens internas ao usuário. Para alterações de estado, preferir comandos idempotentes e transações/RPCs que façam a regra inteira. Adicionar testes de erro, repetição e concorrência.

### 14 — Média: verificação de preços pode exceder o tempo disponível e tem pouca capacidade

**Evidência:** [cron de verificação][price-cron], linhas 7, 10 e 47; [extrator][extract], timeout padrão de 9 segundos; [agendamento][vercel].

São 15 URLs buscadas sequencialmente, com até 9 segundos cada: **135 segundos só de fetch** para uma função configurada com 60 segundos, além das queries. Um lote de lojas lentas pode ser interrompido antes de terminar.

O cron roda uma vez por dia e processa 15 ofertas. Com 300 ofertas, um ciclo ideal completo já leva cerca de 20 dias. Falha de consulta pode ainda ser devolvida como `ok: true` com zero verificações. `falhas_verificacao` também não volta a zero quando a página volta a responder sem preço, embora o comentário descreva falhas consecutivas.

**Correção:** impor orçamento global de execução, concorrência pequena e controlada, checkpoints e idempotência. Dimensionar frequência/lote pelo catálogo e capacidade da hospedagem. Distinguir timeout, bloqueio da loja, preço ausente e oferta expirada; alertar falhas reais do job.

### 15 — Média: extração automática pode gravar preço ou desconto incorreto

**Evidência:** [parse e JSON-LD][extract], linhas 18–67; atualização automática no [cron][price-cron].

**Confirmação:** `parsePreco("1.299")` retornou `1.299`, embora em conteúdo brasileiro possa significar R$ 1.299; `parsePreco("-19,90")` retornou `19.9` porque o sinal é descartado.

O JSON-LD usa a primeira oferta encontrada sem garantir que pertença ao produto principal ou esteja em BRL. `AggregateOffer.highPrice` é interpretado como preço original, embora represente o preço mais alto entre ofertas, não necessariamente um preço anterior do mesmo produto. No preview de encurtadores, detectores usam a URL original em vez da URL final da resposta.

**Impacto:** atualização errada do preço, descontos exagerados, mudança da temperatura e disparo de alertas incorretos.

**Correção:** validar moeda, identidade do produto, tipo de oferta e disponibilidade; interpretar formato por fonte/contexto; não tratar `highPrice` automaticamente como preço anterior. Colocar mudanças discrepantes em revisão e guardar fonte, data e confiança da extração.

### 16 — Média: agregações em memória ficam incorretas com o crescimento dos dados

**Evidência:** [engajamento em lote][engagement-api], [contagem de votos][vote-route], [admin][admin-page], [perfil público][profile-api] e API do ranking de usuários.

Votos são lidos linha por linha e contados no servidor. O Supabase retorna, por padrão, no máximo 1.000 linhas por consulta; o limite é configurável, conforme a [documentação de select](https://supabase.com/docs/reference/javascript/select). Um lote de cards populares pode ultrapassar esse teto, afetando até o reconhecimento do voto do usuário. Não foi inspecionado o limite instalado no projeto remoto.

No perfil há uma falha independente desse limite: a lista é limitada a 30 promoções, e o total publicado e a soma de cliques são calculados sobre essas mesmas 30. No painel, `total` usa count exato, mas as demais estatísticas usam as linhas retornadas, podendo divergir.

**Correção:** calcular COUNT/SUM e agrupamentos no banco; consultar o voto pessoal separadamente; paginar as listas de registros. Separar totais do catálogo da página de resultados exibida.

### 17 — Média: histórico passa a chamar um preço antigo de “atual”

**Evidência:** [histórico][history-route], linhas 20–38. A consulta ordena ascendente e limita a 365 registros; o último desse recorte vira `stats.atual`.

**Impacto:** a partir do 366º registro, o preço atual e os extremos deixam de refletir o conjunto completo. O frontend pode afirmar “menor preço já registrado” a partir de uma amostra antiga. São 365 pontos, não 365 dias.

**Correção:** consultar os pontos recentes e reordená-los para exibição; buscar o preço atual explicitamente; calcular mínimo/máximo por agregação sobre o período prometido. O gráfico também deve distribuir o eixo por datas reais e não rotular sempre o último registro como “Hoje”.

### 18 — Média: fallback de imagens usa domínio não permitido

**Evidência:** [PromoImage][promo-image], linha 15; [PromoCard][promo-card], linha 54; [configuração de imagens][next-config], linha 16.

`placehold.co` é usado quando a promoção não tem imagem, mas não está em `remotePatterns`. A checagem do matcher real do Next retornou `false` para esse endereço. Em desenvolvimento há erro de origem não permitida; em produção o otimizador pode rejeitar a imagem. `onError` não substitui a validação da origem e a troca direta de `src` deixa o `srcSet` gerado pelo Next inconsistente.

O formulário aceita imagens de qualquer domínio, enquanto a exibição permite apenas alguns. Portanto, um preview/cadastro pode aceitar conteúdo que não consegue mostrar.

**Correção:** usar placeholder local e um componente único com fallback por estado React. Validar origens suportadas na entrada ou implementar um caminho controlado para imagens externas. Ajustar `sizes` para as quatro colunas reais do desktop e priorizar apenas a imagem principal visível.

### 19 — Média: catálogo e painel têm cortes sem navegação para o restante

**Evidência:** [home][home], linha 76; páginas de categoria/loja; [admin][admin-page].

Home, categoria e loja limitam a 40 ofertas, sem carregar mais ou paginação. `pagina` existe no tipo da home, mas não entra na query. O painel mostra só 50 promoções aprovadas e não oferece navegação para as antigas. Salvos e notificações também têm limites fixos.

**Impacto:** itens existentes ficam inacessíveis por navegação normal; as contagens visuais podem ser confundidas com totais. Administrar catálogo maior exige conhecer IDs ou acessar o banco.

**Correção:** paginação por cursor com desempate estável, estado na URL e total quando necessário. No admin, adicionar busca e filtros por situação, incluindo rejeitadas, arquivadas e problemas de verificação.

### 20 — Média: autenticação e cache de engajamento são duplicados e inconsistentes

**Evidência:** [useAuth][auth-hook], linhas 15–21; [VotoBar][vote-ui], [FavoritarButton][favorite-ui] e [EngajamentoProvider][engagement-ui].

Cada instância de `useAuth()` chama `getUser()` e registra sua própria subscription. Quarenta cards montam aproximadamente 80 instâncias só entre voto e favorito, além do header. Em sessão autenticada isso multiplica chamadas de autenticação e listeners. O carregamento em lote de votos é uma melhoria, mas não resolve essa duplicação.

O provider mantém os dados por ID da promoção, sem a identidade do usuário. Login/logout/troca de conta não invalida `meuVoto` e `favoritado`. Falha no lote é capturada, mas os componentes continuam no ramo `temProvider`; o fallback individual descrito no comentário não existe. Pode haver carregamento persistente ou tentativas repetidas, sem mensagem útil.

**Correção:** um AuthProvider para a sessão inteira, cache por usuário e promoção, invalidação em mudanças de sessão e mutações, além de estados explícitos de erro/retry. Reutilizar o lote nas páginas de salvos e perfil, que ainda montam cards sem o provider.

### 21 — Média: controles contra abuso não cobrem os caminhos de escrita

**Evidência:** [rate limit][rate-limit], [clique][click-route], [alertas][alerts-api] e policies de comentários/alertas nas migrations.

O limitador reside em memória por instância; cold starts e múltiplas instâncias não compartilham limites. Cliques e criação de alertas não o usam. Cliques artificiais influenciam rankings, badge de 100 cliques e a regra de arquivamento por baixo engajamento.

Nos arquivos SQL, usuários podem inserir diretamente seus comentários e alertas pelo Supabase. Quando esses grants estão disponíveis, os limites HTTP são contornáveis. A policy de comentários verifica apenas `user_id`: `user_nome`, avatar e data podem ser fornecidos diretamente. Alertas não têm cota; cada publicação executa um loop de correspondências dentro da transação. `%` e `_` em termos entram no LIKE como curingas, e um usuário com vários termos pode receber várias notificações da mesma oferta.

**Correção:** decidir explicitamente quais escritas passam pela API e quais passam por RLS. Aplicar limites e identidade no banco quando o acesso direto for permitido. Usar limitação compartilhada, deduplicação de cliques compatível com privacidade, cotas de alertas, correspondência literal e processamento assíncrono para notificações em volume. Não restringir anon SELECT sem considerar o feed Realtime.

### 22 — Média: qualidade e configuração não são verificadas automaticamente

**Evidência:** [scripts][package], [next.config][next-config], [setup][setup] e [.env.example][env-example].

- Lint sem configuração; build deliberadamente ignora ESLint.
- Não foram encontrados testes automatizados nem workflow de CI versionado.
- `SETUP.md` não orienta a aplicação das migrations nem documenta toda a configuração dos crons/admin.
- Variáveis usadas por integrações de afiliados e Mercado Livre não constam de `.env.example`.
- Tipos do Supabase não são gerados do schema; coerções `as Promo[]` e `any` escondem diferenças. O tipo `Promo` não modela todo o estado de moderação/verificação.
- Regras e helpers aparecem duplicados: admin, categorias, tempo relativo, perfil e clique.

**Correção:** configurar lint não interativo e CI com `npm ci`, tipos, build, testes críticos e auditoria. Validar variáveis na inicialização sem registrar valores secretos. Gerar tipos do banco, separar DTOs públicos dos registros internos e centralizar regras. Documentar setup reproduzível, backup/restauração e configuração externa.

### 23 — Média: callbacks de autenticação permitem redirecionamento externo

**Evidência:** [callback geral][auth-callback], linha 13, e [callback administrativo][admin-callback], linha 14. O parâmetro `next` é concatenado a `origin` sem validar um caminho local.

**Confirmação isolada:** concatenar `https://apenaspromo.com.br` com `@outside.example/path` produz uma URL cuja origem é `https://outside.example`. O hostname original vira parte da informação de usuário na URL.

**Impacto:** após uma troca válida do código de autenticação, o visitante pode ser enviado a um destino externo controlado por terceiro. Isso não demonstra vazamento do código ou da sessão; é um redirecionamento indevido útil a phishing. A exploração depende de chegar ao callback com código válido e `next` manipulado.

**Correção:** aceitar somente caminhos locais, construir a URL com base explícita e confirmar que `destination.origin === origin`. Consolidar os dois callbacks, validar redirects e preservar o destino legítimo do usuário.

## Melhorias complementares

### Interface e acessibilidade

A home desktop apresenta hierarquia visual clara entre destaque, filtros e cards. A base de componentes é reutilizável, mas há pontos a melhorar:

- Modal de login: sem semântica de diálogo, nome acessível no botão de fechar, gerenciamento de foco, retorno de foco e fechamento por Escape implementados.
- Formulários: vários labels não estão associados aos inputs; ações só com ícone, como enviar comentário/adicionar alerta, precisam de nomes acessíveis.
- Menus e abas: expor estado aberto/selecionado, navegação por teclado e `aria-expanded`/`aria-selected` conforme o componente.
- Textos secundários muito escuros merecem medição de contraste. A inspeção visual não substitui um teste WCAG.
- Respeitar `prefers-reduced-motion` nas animações.
- Diferenciar “não há ofertas” de “não foi possível carregar”. A home exibiu estado vazio quando o ambiente bloqueou o banco, demonstrando que a falha é ocultada.
- Exibir feedback quando copiar cupom, votar, remover alerta ou buscar dados falhar. A remoção otimista de alerta atualmente não restaura o item em falha.
- `tempoRelativo()` só calcula passado; aplicado à expiração futura pode exibir “Expira em agora mesmo”. Usar formatação específica de prazo.
- Corrigir o plural construído como `promoção` + `ões`, que resulta em “promoçãoões”.
- Preservar busca/filtros na navegação e sincronizar a caixa de busca ao voltar/avançar no navegador.

### Desempenho e arquitetura

- Reservar `service_role` às operações que realmente precisam ignorar RLS; tornar explícito o acesso público e o acesso por usuário.
- Criar funções de domínio para publicação, voto, clique e moderação, reduzindo regras distribuídas entre rotas, SQL e UI.
- Medir as queries principais com EXPLAIN antes de adicionar índices. Os índices atuais são majoritariamente simples; filtros por status/validade e ordenação podem justificar índices compostos/parciais.
- A busca da API faz full-text apenas em `titulo`, enquanto o índice existente usa uma expressão com título e descrição. Alinhar busca e índice e evitar semânticas diferentes entre API e home.
- Deduplicar queries de metadata e página com cache por request quando apropriado. O perfil consulta o conjunto inteiro em `generateMetadata` e na renderização.
- Colocar o carregamento assíncrono dentro dos limites de Suspense: hoje a home aguarda as queries antes de chegar ao fallback do grid.
- Guardar histórico de decisões administrativas e estado de verificação em vez de inferir tudo de booleanos e contadores.
- Remover comentários desatualizados que prometem proteções ou comportamentos não implementados.

### SEO e confiança na oferta

- Revisar o JSON-LD para representar os dados efetivos: votos sobre a qualidade de uma oferta não equivalem automaticamente a avaliações do produto; nome da loja não é necessariamente a marca do produto.
- Não declarar disponibilidade em estoque ou validade de 30 dias sem informação que sustente isso. Atualmente o detalhe preenche esses valores mesmo sem verificação.
- Manter sitemap coerente com publicação/expiração, paginá-lo quando crescer e não pressupor que `limit(5000)` sobreponha o teto configurado do Supabase.
- Definir metadata/noindex de páginas pessoais e estados vazios quando apropriado. `robots.txt` sozinho não é uma regra de autenticação.
- Mostrar quando o preço foi verificado, condições de cupom/frete e se o preço anterior veio da loja ou foi informado pelo autor.
- Consolidar a divulgação de afiliados no layout compartilhado: o footer aparece em algumas páginas, mas não na página individual com o principal botão de compra.
- Não tratar esconder links em uma única API como mecanismo de proteção comercial: outras respostas, props do cliente e acesso público ao banco ainda podem conter esses campos. Definir DTOs pelo que o produto realmente precisa expor.

### Observabilidade e operação

- Monitorar erros 5xx, latência, falhas de publicação, saldo de pendências e sucesso/duração dos crons.
- Registrar resultado real de cada verificação de preço, com motivo de falha e próxima tentativa.
- Configurar alertas de jobs atrasados; ofertas antigas visíveis não permitem concluir por si só se os crons estão instalados ou funcionando.
- Criar ambiente de staging e ensaio de restauração. Testar migrations novas sobre banco vazio e sobre uma cópia sanitizada do schema anterior.
- Se RPCs forem chamadas pelo serviço após revogar EXECUTE de PUBLIC, confirmar e versionar os grants necessários para `service_role`. BYPASSRLS não significa ignorar todo privilégio de função.

## Ordem sugerida de correção

| Etapa | Entregas | Critério de conclusão |
|---|---|---|
| 1. Segurança imediata | Achados 01–04, 06 e 23 | Usuário comum bloqueado em toda rota admin; JSON-LD seguro; URLs internas/redirects bloqueados; dependências corrigidas e reavaliadas |
| 2. Integridade e receita | 05, 07, 08, 12 e 13 | Banco reconstruído do zero; CTA usa link manual; lojas normalizadas; dados inválidos rejeitados; erro no banco nunca vira sucesso |
| 3. Fluxos e atualização | 09–11, 14, 15 e 20 | Login acessível; ranking/feeds atualizam; cron termina dentro do orçamento; cache acompanha usuário; preços suspeitos não são publicados automaticamente |
| 4. Crescimento e manutenção | 16–19, 21 e 22; acessibilidade/observabilidade | Contagens corretas em volume; catálogo paginado; limites compartilhados; CI e testes de regressão operantes |

Não é necessário reescrever o projeto para resolver os problemas. A correção pode ser incremental, começando pelas fronteiras de autorização, publicação e validação e reutilizando os componentes existentes.

## Testes de regressão com maior retorno

1. Matriz de autorização para todas as APIs administrativas, incluindo DELETE/PATCH básicos.
2. Promo pendente, rejeitada, inativa e expirada em feed, detalhe, clique, perfil, sitemap e Open Graph.
3. Título/descrição com caracteres HTML no JSON-LD, URLs IPv6/redirect/DNS interno e limite de resposta.
4. Criação/edição com tipos errados, preço negativo, título vazio, moeda e datas inválidas.
5. Link manual diferente da URL do produto, com verificação do destino do CTA.
6. Build do banco desde zero, voto, histórico, denúncias e notificações após todas as migrations.
7. Mais de 1.000 votos, mais de 30 ofertas por usuário e mais de 365 pontos no histórico.
8. Falha e concorrência em voto/favorito/denúncia; banco indisponível; timeout no cron.
9. Aprovação e edição via Realtime com filtros/ordenação ativos.
10. Login/logout/troca de usuário, lote de engajamento com erro e navegação acessível por teclado.

[admin-route]: <C:/Users/heito/Documents/Claude/Projects/Site Promos/src/app/api/admin/promos/[id]/route.ts:16>
[home-jsonld]: <C:/Users/heito/Documents/Claude/Projects/Site Promos/src/app/page.tsx:171>
[promo-jsonld]: <C:/Users/heito/Documents/Claude/Projects/Site Promos/src/app/promo/[id]/page.tsx:154>
[preview]: <C:/Users/heito/Documents/Claude/Projects/Site Promos/src/app/api/promos/preview-url/route.ts:19>
[extract]: <C:/Users/heito/Documents/Claude/Projects/Site Promos/src/lib/extrair-preco.ts:18>
[package]: <C:/Users/heito/Documents/Claude/Projects/Site Promos/package.json:5>
[schema]: <C:/Users/heito/Documents/Claude/Projects/Site Promos/supabase/schema.sql:12>
[schema-policy]: <C:/Users/heito/Documents/Claude/Projects/Site Promos/supabase/schema.sql:132>
[temperature-sql]: <C:/Users/heito/Documents/Claude/Projects/Site Promos/supabase/migrations/007_votos_quente_frio.sql:83>
[report-route]: <C:/Users/heito/Documents/Claude/Projects/Site Promos/src/app/api/promos/[id]/report/route.ts:64>
[setup]: <C:/Users/heito/Documents/Claude/Projects/Site Promos/SETUP.md:21>
[status-sql]: <C:/Users/heito/Documents/Claude/Projects/Site Promos/supabase/migrations/005_status_promos.sql:22>
[promo-button]: <C:/Users/heito/Documents/Claude/Projects/Site Promos/src/app/promo/[id]/PromoPageClient.tsx:7>
[click-route]: <C:/Users/heito/Documents/Claude/Projects/Site Promos/src/app/api/promos/[id]/click/route.ts:25>
[submission]: <C:/Users/heito/Documents/Claude/Projects/Site Promos/src/app/api/promos/submeter/route.ts:37>
[store-page]: <C:/Users/heito/Documents/Claude/Projects/Site Promos/src/app/loja/[slug]/page.tsx:45>
[admin-layout]: <C:/Users/heito/Documents/Claude/Projects/Site Promos/src/app/admin/layout.tsx:20>
[ranking]: <C:/Users/heito/Documents/Claude/Projects/Site Promos/src/app/ranking/page.tsx:20>
[realtime]: <C:/Users/heito/Documents/Claude/Projects/Site Promos/src/components/PromoFeedRealtime.tsx:25>
[category-page]: <C:/Users/heito/Documents/Claude/Projects/Site Promos/src/app/categoria/[slug]/page.tsx:76>
[promos-api]: <C:/Users/heito/Documents/Claude/Projects/Site Promos/src/app/api/promos/route.ts:110>
[vote-route]: <C:/Users/heito/Documents/Claude/Projects/Site Promos/src/app/api/promos/[id]/votar/route.ts:60>
[price-cron]: <C:/Users/heito/Documents/Claude/Projects/Site Promos/src/app/api/cron/verificar-precos/route.ts:7>
[vercel]: <C:/Users/heito/Documents/Claude/Projects/Site Promos/vercel.json:3>
[engagement-api]: <C:/Users/heito/Documents/Claude/Projects/Site Promos/src/app/api/promos/engajamento/route.ts:24>
[admin-page]: <C:/Users/heito/Documents/Claude/Projects/Site Promos/src/app/admin/page.tsx:24>
[profile-api]: <C:/Users/heito/Documents/Claude/Projects/Site Promos/src/app/api/usuarios/[id]/route.ts:42>
[history-route]: <C:/Users/heito/Documents/Claude/Projects/Site Promos/src/app/api/promos/[id]/historico/route.ts:14>
[promo-image]: <C:/Users/heito/Documents/Claude/Projects/Site Promos/src/components/PromoImage.tsx:14>
[promo-card]: <C:/Users/heito/Documents/Claude/Projects/Site Promos/src/components/PromoCard.tsx:33>
[next-config]: <C:/Users/heito/Documents/Claude/Projects/Site Promos/next.config.ts:10>
[home]: <C:/Users/heito/Documents/Claude/Projects/Site Promos/src/app/page.tsx:47>
[auth-hook]: <C:/Users/heito/Documents/Claude/Projects/Site Promos/src/hooks/useAuth.ts:7>
[vote-ui]: <C:/Users/heito/Documents/Claude/Projects/Site Promos/src/components/VotoBar.tsx:23>
[favorite-ui]: <C:/Users/heito/Documents/Claude/Projects/Site Promos/src/components/FavoritarButton.tsx:15>
[engagement-ui]: <C:/Users/heito/Documents/Claude/Projects/Site Promos/src/components/EngajamentoProvider.tsx:21>
[rate-limit]: <C:/Users/heito/Documents/Claude/Projects/Site Promos/src/lib/rate-limit.ts:3>
[alerts-api]: <C:/Users/heito/Documents/Claude/Projects/Site Promos/src/app/api/alertas/route.ts:22>
[env-example]: <C:/Users/heito/Documents/Claude/Projects/Site Promos/.env.example:1>
[auth-callback]: <C:/Users/heito/Documents/Claude/Projects/Site Promos/src/app/auth/callback/route.ts:7>
[admin-callback]: <C:/Users/heito/Documents/Claude/Projects/Site Promos/src/app/api/auth/callback/route.ts:8>
