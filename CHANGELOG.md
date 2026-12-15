# Changelog

## [0.11.0] - 2026-12-15

### Adicionado
- Cores por estado com as 4 cores da logo: Areia enquanto trabalha, Brasa quando precisa de você (permissão, pergunta, aviso, erro), Laguna no pronto, no foco e no arquivo.
- "Sempre" no pedido de permissão: permite e grava no projeto a regra que o próprio Claude Code sugeriu (`.claude/settings.local.json`). Só aparece quando há sugestão.
- Perguntas do Claude (AskUserQuestion) na ilha, com as opções como botões e "Responder no terminal" para devolver ao terminal.
- "Terminal" no aviso de pronto: traz para a frente a janela da sessão (Windows).
- Passos e linhas mudadas: a ilha mostra +N −M em cada edição e o total da sessão.
- Tela inicial ao passar o mouse com a ilha parada: tarefas concluídas hoje, uso do plano de 5 h e um timer de foco de 25 min, que segue numa pílula com a ilha fechada.
- Arrastar um arquivo até a ilha: ela copia o caminho e traz o terminal da sessão para a frente, para colar no Claude.

## [0.10.0] - 2026-12-11

### Adicionado
- Aprovar pelo celular: com "Aprovar pelo celular" ligado, cada pedido de permissão chega no app ntfy com os botões Permitir e Negar. Os tópicos são nomes sorteados e cada pedido leva um código de uso único. Com o celular ligado, a ilha espera até 2 minutos pela resposta.
- Atualização automática: a ilha procura versão nova ao abrir e a cada 6 horas, avisa "Versão X disponível" e instala com um clique. Os instaladores são assinados no GitHub Actions. No Linux vale para o AppImage; o .deb segue pelo apt ou baixando de novo.

## [0.9.0] - 2026-11-24

### Adicionado
- Versões para Mac (Apple Silicon e Intel) e Linux (.deb e AppImage), compiladas pelo GitHub Actions.
- No Linux, quem usa o microfone vem do `pactl` (PipeWire ou PulseAudio) e a tela cheia vem do `xprop`. No Mac, a ilha some quando o microfone está em uso e um app marcado está aberto.
- "Abrir com o sistema" nas configurações, nos três sistemas.
- Botão "Ligar os hooks do Claude Code de novo" nas configurações. No Mac e no Linux o app liga os hooks na primeira abertura.

### Mudado
- A lista de apps compara nomes sem ".exe", com as variantes de Windows, Mac e Linux. A lista extra aceita os dois jeitos.

## [0.8.0] - 2026-11-24

Primeira versão pública.

### Adicionado
- Pílula sempre no topo com a ferramenta em uso, o tempo, o aviso de pronto e os pedidos de permissão com Permitir e Negar.
- Várias sessões ao mesmo tempo: número na pílula e uma linha por projeto quando aberta.
- Uso do plano (janela de 5 horas e semana) pela statusline do Claude Code.
- Arrastar e soltar em seis cantos ou no meio das laterais, onde a ilha fica em pé.
- Janela de configurações: o que esconde a ilha (chamadas por app, Discord, tela cheia, lista extra), não perturbe por horário, opacidade, tamanho e modo compacto.
- Logo e ícones novos.

### Segurança
- O servidor local recusa pedidos com cabeçalho `Origin` e corpo que não seja JSON, para um site no navegador não mostrar pedidos de permissão falsos na ilha.
