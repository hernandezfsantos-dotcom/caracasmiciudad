# Muévete.hoy · Auditoria e entrega da primeira fase

## Linha de base

Auditoria de 11 de dezembro de 2026. A versão pública foi confrontada com o `main` em `d8d678ea7da2bc806a4ee91e858c0fb8d2c949ae`. O ponto de recuperação local é `backup/pre-auditoria-20261211`, que aponta para o mesmo commit. Esta entrega parte desse código e mantém o catálogo, as imagens, a autenticação e os importadores existentes. [Página pública de Caracas](https://hernandezfsantos-dotcom.github.io/caracasmiciudad/?ciudad=caracas) · [Commit de recuperação](https://github.com/hernandezfsantos-dotcom/caracasmiciudad/commit/d8d678ea7da2bc806a4ee91e858c0fb8d2c949ae)

| Área | Evidência inicial | Limite da verificação |
|---|---|---|
| Catálogo público | 14 cartões de Caracas em Chromium a 320, 390, 768 e 1440 px, com ficha ampliada e favorito testados. Sem scroll horizontal nessas larguras. | Contagem da sessão de auditoria. Catálogo e datas mudam. |
| Autenticação | A página abre a entrada de organizador. O endpoint público de configuração respondeu 200 com Google e e-mail ativados. | Entrada com credenciais, confirmação, entrega de e-mail e recuperação completas carecem de conta de teste autorizada. |
| Publicação e moderação | O frontend grava anúncios no Supabase e os administradores usam RPCs de moderação. Os cartões consultam anúncios publicados e futuros. | O percurso de criação a aprovação foi exercitado com dados isolados, sem publicar eventos fictícios. |
| Favoritos | Corações da portada guardados no navegador e favoritos da conta consultados no Supabase. A conta já reúne as duas origens. | Favoritos locais continuam associados ao navegador. |
| Reservas | A migração existente confirma reservas gratuitas com controlo de lotação e bloqueia reservas pagas. | A revisão baseia-se nos ficheiros versionados e em PostgreSQL isolado. |
| Pagamentos | A demonstração de 10% ao comprador está identificada como simulação. Existem ainda condições anteriores no fluxo de coordenação de anúncios pagos. | Os pagamentos automáticos, comprovativos fiscais e liquidações reais não estão integrados no site auditado. |
| Arquitetura | GitHub Pages serve HTML, CSS e JavaScript. O Supabase é usado para autenticação, PostgREST, RPC e Storage. Existe também Worker/D1 no repositório, com lógica própria. | O deploy e o modelo de autenticação efetivo desse Worker carecem de validação antes de lhe confiar dinheiro ou dados privados. |
| Segurança e dados | Foram revistos os ficheiros SQL de proteção de anúncios, reservas, moderação, notificações e permissões. | A ligação Supabase não forneceu acesso ao esquema de produção. O histórico de migrações e as políticas efetivas em produção carecem de comparação com uma cópia autorizada. |
| My AI Office | As rotas e estruturas de importação de agendas e atividades externas continuam disponíveis. | A automação externa, os seus horários e a entrega de alertas carecem de acesso ao gestor da integração. |

## Benchmark oficial

| Referência | Funcionalidade anunciada pela fonte | Adaptação proposta para Muévete.hoy |
|---|---|---|
| Ecossistema Yummy | Reúne marketplace, bilheteira, publicidade, negócios e fidelização em produtos especializados. [Yummy](https://www.yummysuperapp.com/) | Navegação por intenção e separação entre cliente, organizador e administração. |
| Marketplace Yummy | Publicação pessoal gratuita e proposta comercial por dimensão do catálogo. [Marketplace](https://info.yummy-marketplace.com/) | Publicação gratuita para todas as atividades elegíveis. Serviços de visibilidade ou produtividade são opcionais. |
| Venda no Yummy | A página comercial explica que o vendedor recebe o preço anunciado e que o comprador assume a taxa no checkout. Os planos de catálogo são apresentados à parte. [Vende con nosotros](https://info.yummy-marketplace.com/vende-con-nosotros) | Permitir escolher um de três modelos no servidor. A hipótese inicial testada é 15% ao organizador. A demonstração existente de 10% ao comprador continua durante a transição. |
| Portal de comércios | Guia para catálogo, pedidos, pagamentos, papéis, chat e ajuda. [Portal de comercios](https://info.yummy-marketplace.com/portal-comercios) | Portal orientado a eventos, lotação, entradas e equipas com permissões por atividade. |
| Ads Manager | Anunciante carrega o material, escolhe espaço, dias e cidades, consulta disponibilidade, orçamento e métricas de impressão, clique e CTR. [Yummy Ads](https://marcas.yummysuperapp.com/) | Começar com espaços por período e preço fixo, identificados como patrocinados. CPC, CPM e atribuição exigem medição fiável. |
| Corporate | Ferramentas de orçamento empresarial, faturação consolidada, API e benefícios de lealdade para colaboradores. [Yummy Corporate](https://corporate.yummysuperapp.com/) | Ofertas para empresas e compra coletiva de bilhetes. Validar condições, procura e parceiros antes de definir pacotes pagos. |
| Ticketing | Diferença entre entrada livre, reservada e atribuída. Acompanhamento de vendas, aforo, acessos e canais. [Ticketmundo Ticketing](https://ticketmundo.com.ve/ticketing) | Bilhetes gratuitos com QR de uso único como primeiro fluxo. Lugares marcados e sessões exigem inventário próprio. |
| Ferramentas de venda Ticketmundo | Múltiplas moedas, experiência mobile, bancos/processadores, cupões, estacionamento e complementos. [Ticketmundo Vende](https://ticketmundo.com.ve/vende-con-nosotros) | Contratar primeiro um prestador compatível com bilheteira. Separar liquidação, reembolso, conversão e complementos. |

As descrições das referências são funcionalidades publicamente anunciadas pelos respetivos fornecedores. A estratégia de Muévete.hoy e as hipóteses de preço são propostas deste projeto.

## Mudanças verificadas nesta branch

- Navegação inferior mobile com Inicio, Explorar, Publicar, Favoritos e Mi cuenta. Capa 16:10 e ficha ampliada existentes.
- Pesquisa por termos de título, localização, categoria, texto e organizador. Filtro «De pago» e «Gratis» mutuamente exclusivos, combináveis com datas e categorias. Itens editoriais sem datas futuras deixam a agenda.
- Publicação em quatro passos com validação, rascunho local, pré-visualização do cartão com a capa real de 1200 × 750 px e indicação pós-envio de que publicar é gratuito. As opções atuais de reserva gratuita e coordenação de pagamento continuam disponíveis.
- Gestão comercial de teste com três modelos exclusivos, percentagem em pontos base, arredondamento no servidor, separação entre preço, taxa e valor a receber, e auditoria administrativa. A migração dispensa a aceitação de comissão de venda para anúncios gratuitos. O modelo é configurável. Os valores históricos são preservados.
- Entradas digitais para reservas gratuitas confirmadas. Validação atómica e específica do organizador. Leitura pela câmara quando o navegador suporta a API nativa de QR. Alternativa por código. Entradas de compras pagas permanecem fora deste fluxo.
- Descrições editoriais, canonical e sitemap com dez URLs. O próximo passo para indexação de eventos é uma rota pública com conteúdo disponível no HTML inicial e dados estruturados baseados no estado e na data reais.

As migrações são `20261211143828_configuracao_comercial_muevete.sql` e `20261211143830_entradas_gratis_muevete.sql`. Foram aplicadas apenas no PostgreSQL isolado. As preferências de comissão são preparadas para simulações e nenhum método de cobrança foi ativado.

## Métodos de pagamento e dependências

| Método | Evidência e condição de adoção |
|---|---|
| Pago Móvil | Banesco apresenta PagoMóvil e soluções de pagamentos comerciais. A API, a confirmação, os limites e a aptidão para dividir pagamentos precisam de contrato e testes. [Banesco](https://www.banesco.com/) |
| Transferência bancária | Candidata a verificação manual e reconciliação com referência única. Confirmar com o banco escolhido o processo e a evidência admissível por transação. [Banesco](https://www.banesco.com/) · [Mercantil](https://www.mercantilbanco.com/) |
| Cartões | Banesco anuncia soluções de comércio eletrónico. Validar aceitação comercial, checkout no prestador, reembolsos, moeda e liquidação. [Banesco](https://www.banesco.com/) |
| Zelle | O site oficial exige contas bancárias elegíveis. A aceitação pela entidade venezuelana, o uso comercial, a reconciliação e a relação contratual carecem de confirmação. [Zelle](https://www.zelle.com/) |
| PayPal | A consulta direta da página venezuelana devolveu 403 nesta sessão. Disponibilidade comercial, levantamento e divisão a verificar com o fornecedor. [PayPal Venezuela](https://www.paypal.com/ve/home) |
| Cashea | A Cashea anuncia financiamento em prestações e uma oferta para comércios. É necessário confirmar parceria, elegibilidade para bilhetes e operação de cancelamentos. [Cashea](https://www.cashea.app/) |

Para ligar cobranças, preparar sandbox, webhooks assinados, idempotência, lotação com expiração, reconciliação, comprovativos e reembolsos. A entidade comercial precisa de esclarecer conformidade fiscal, custódia, liquidação e divisão contratual junto do prestador. A conversão USD/VES exige uma fonte aprovada, instante de validade e cotação gravada na transação. A simulação desta entrega apresenta somente a moeda do preço.

## Validação, publicação e recuperação

- Playwright no site público antes das alterações, em quatro larguras. O teste abriu fichas de evento, alternou favoritos no navegador isolado e confirmou o estado anunciado dos métodos de autenticação.
- Playwright na pré-visualização com dados isolados. Passaram publicação em quatro passos, recuperação de rascunho, submissão e aprovação, capa na homepage, pesquisa textual e filtros de preço, QR de reserva gratuita, rejeição de segunda validação e controlo de comissões.
- PostgreSQL local PGlite com esquema de teste e SQL versionado. Passaram publicação gratuita, os três modelos, validação de moedas e valores, auditoria, controlo administrativo, reserva gratuita idempotente, privacidade e uso único do bilhete, bloqueio da reserva paga e preservação do registo histórico.
- Falta validar a captura de QR com câmara física, OAuth e e-mail completos, concorrência com ligações independentes, políticas de produção, funcionalidades administrativas restantes e tempos de carregamento em ligações móveis reais.
- Para regressar à versão pública de partida, voltar a servir `d8d678e`. Antes de aplicar as migrações numa base real, comparar o esquema efetivo, criar um backup verificável e ensaiar num projeto separado. Num eventual rollback após emissão de entradas, manter os dados de entradas, utilização e auditoria enquanto se recupera a interface anterior.

## Evolução por dependências

1. **Fundação restante.** Associar contas de teste, verificar RLS real, publicação por cidade e as modalidades informativa, externa, contacto e recorrente. Completar equipa, páginas comerciais e catálogo local com dados efetivos.
2. **Primeiras receitas.** Validar prestador de pagamentos e lançar em sandbox. Criar inventário de espaços patrocinados, orçamentos por duração, pagamento/reconciliação, aprovação e expiração. Publicar destaques apenas quando existir uma campanha real.
3. **Ferramentas comerciais.** Métricas fiáveis, pedidos de propostas, páginas de organizadores, equipas, assinatura Pro opcional, publicidade autogerida e formação de operadores.
4. **Benefícios e crescimento.** Plus e Club dependem de oferta e parceiros. Mensagens, avaliações verificadas, complementos, IA e integrações API requerem permissões, custos e avaliação próprios.
