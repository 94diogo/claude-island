<p align="center"><img src="brand/banner.png" alt="Claude Island: uma ilha no topo da tela que mostra o que o Claude Code está fazendo" width="100%"></p>

# Claude Island

Uma pílula sempre no topo da tela, no Windows, no Mac e no Linux, que mostra o que o Claude Code está fazendo: a ferramenta em uso, há quanto tempo, quando ele terminou e quando precisa de você. Pedidos de permissão aparecem na própria ilha, com os botões Permitir e Negar.

**[Site](https://94diogo.github.io/claude-island/)** · **[Baixar](../../releases/latest)**

<p align="center"><img src="brand/estados.png" alt="Três momentos da ilha, colada no topo da tela: aberta com duas sessões e o uso do plano, pedindo permissão para rodar git push, e a tela inicial com o plano, as tarefas do dia e o timer de foco" width="100%"></p>

## O que ela faz

- Enquanto o Claude trabalha, a pílula mostra a ferramenta e o argumento (`Bash cargo build`, `Edit island.css`) e um relógio.
- Com o mouse parado meio segundo em cima, ou com um clique, ela abre e mostra os últimos passos. Com várias sessões ao mesmo tempo, mostra uma linha por projeto.
- Pedidos de permissão chegam na ilha com Negar, Permitir e, quando o Claude Code sugere uma regra, Sempre (grava a regra no `.claude/settings.local.json` do projeto). Se ninguém clicar em 30 s, o pedido volta para o terminal como sempre.
- Perguntas do Claude (AskUserQuestion) aparecem com as opções como botões; "Responder no terminal" devolve a pergunta ao terminal.
- A cor diz o estado, com as cores da logo: areia enquanto trabalha, brasa quando precisa de você, laguna quando termina.
- Cada edição mostra as linhas mudadas (+N −M), e o aviso de pronto tem um botão que traz o terminal da sessão para a frente (Windows).
- Com a ilha parada, passar o mouse abre a tela inicial: tarefas concluídas hoje, uso do plano e um timer de foco de 25 minutos.
- Arraste um arquivo até a ilha: ela copia o caminho e traz o terminal da sessão para a frente, para você colar no Claude.
- Quando termina, aparece um ✓ com o tempo total. Quando ele está esperando você, aparece um aviso.
- O uso do plano (janela de 5 horas e semana, com o horário em que cada uma zera) aparece para quem tem Pro, Max ou Ultra.
- Dá para arrastar e soltar em qualquer canto ou no meio de uma lateral, e ela encaixa. Nas laterais ela fica em pé.
- Ela some em chamadas (Meet, Teams, Zoom, WhatsApp e outros que você marcar), em jogo ou vídeo em tela cheia e no horário de não perturbe.
- A janela é transparente e só a pílula recebe o mouse, então o que está atrás continua clicável.

## Instalar

Em qualquer sistema você precisa do [Claude Code](https://code.claude.com/docs) e do [Node.js](https://nodejs.org). Os instaladores ficam em [Releases](../../releases/latest). Nenhum deles tem assinatura digital, então o sistema pede uma confirmação na primeira vez.

### Windows 10 e 11

1. Baixe o `Claude.Island_x.y.z_x64-setup.exe` e rode. Se aparecer o aviso do SmartScreen, clique em "Mais informações" e depois em "Executar assim mesmo".
2. O instalador liga os hooks no `~/.claude/settings.json` (faz backup antes) e, se você não tiver nenhuma, a statusline que manda o uso do plano. Desinstalar pelo Windows tira os dois.

### Mac (macOS 11 ou mais novo)

1. Baixe o `.dmg` do seu Mac: `aarch64` para Apple Silicon (M1 em diante), `x64` para Intel. Arraste o app para Aplicativos.
2. Na primeira vez, clique com o botão direito no app e escolha "Abrir". Se o macOS disser que o app está danificado, rode no Terminal:
   ```bash
   xattr -dr com.apple.quarantine "/Applications/Claude Island.app"
   ```
3. Na primeira abertura o app liga os hooks sozinho. A ilha fica na barra de menus, sem ícone no Dock.

### Linux

1. Baixe o `.deb` (Debian, Ubuntu e derivados) e instale com `sudo apt install ./Claude.Island_x.y.z_amd64.deb`, ou baixe o `.AppImage`, dê `chmod +x` e rode.
2. Na primeira abertura o app liga os hooks sozinho.
3. A ilha usa o X11 (no Wayland ela roda pelo XWayland) e um compositor para a transparência. O ícone da bandeja precisa de suporte a AppIndicator no seu painel.

Depois de instalar, em qualquer sistema, reinicie as sessões do Claude Code que já estavam abertas. Para a ilha abrir junto com o sistema, ligue "Abrir com o sistema" nas configurações.

### O que muda de um sistema para outro

| | Windows | Mac | Linux |
|---|---|---|---|
| Saber qual app usa o microfone | sim (WASAPI) | não: some se o microfone estiver em uso e um app marcado estiver aberto | sim (`pactl`, PipeWire ou PulseAudio) |
| Esconder em tela cheia | sim | ainda não | sim, no X11 (`xprop`) |
| Clique esquerdo no ícone abre as configurações | sim | sim | não: use o menu do ícone |

Os builds de Mac e Linux saem do GitHub Actions a cada versão. O autor testa no Windows; se algo não funcionar no seu sistema, abra uma issue com o arquivo `claude-island.log` da pasta temporária.

## Configurar

Clique no ícone da ilha na bandeja (no Mac, na barra de menus). A janela tem sete partes, e tudo vale na hora:

- "Esconder a ilha quando" tem um interruptor para cada app de chamada, para o Discord, para tela cheia e para uma lista extra de apps.
- "Não perturbe" recebe o horário e os dias da semana.
- "Aparência" muda a opacidade, o tamanho (de 80% a 140%) e liga o modo compacto.
- "Sistema" liga o "Abrir com o sistema" e tem um botão para ligar os hooks do Claude Code de novo.
- "Celular" manda os pedidos de permissão para o app [ntfy](https://ntfy.sh), com Permitir e Negar (veja abaixo).
- "Atualização" procura versões novas ao abrir e a cada 6 horas. A ilha avisa "Versão X disponível" e um clique instala e reinicia. No Linux isso vale para o AppImage.
- "Uso do plano" liga ou desliga os números na ilha e mostra os valores atuais.

### Aprovar pelo celular

1. Instale o app ntfy (Android ou iPhone).
2. Nas configurações, ligue "Aprovar pelo celular", copie o tópico e assine ele no app.
3. Toque em "Enviar teste" para conferir.

A partir daí, cada pedido de permissão chega no celular com o comando e a pasta, e os botões Permitir e Negar respondem para o PC pelo próprio ntfy, sem abrir porta no seu roteador. Com o celular ligado, a ilha espera até 2 minutos pela resposta antes de devolver o pedido ao terminal.

O tópico é um nome sorteado, e cada pedido leva um código de uso único: uma resposta velha ou inventada não aprova nada. Mesmo assim, quem souber o nome do tópico lê os comandos que o Claude pede para rodar, e eles passam pelo servidor do ntfy.sh. Se o tópico vazar, use "Gerar tópico novo". Para não passar por servidor de terceiros, rode um ntfy próprio e troque o endereço em "Servidor".

As escolhas ficam em `config.json`, na pasta de configuração do app (`%APPDATA%\dev.local.claude-island` no Windows, `~/Library/Application Support/dev.local.claude-island` no Mac, `~/.config/dev.local.claude-island` no Linux). "Voltar ao topo", no menu do botão direito, põe a ilha de volta no topo central.

## Como funciona

```
Claude Code ──hook──▶ island-hook.js ──POST 127.0.0.1:47821──▶ app Tauri ──evento──▶ ilha (HTML/CSS/JS)
            ◀─────────────── decisão de permissão (Permitir/Negar) ◀───────────────
```

- `hook/island-hook.js` lê o evento do Claude Code no stdin e manda para a ilha. Se a ilha estiver fechada, sai em silêncio e o Claude Code segue normal.
- `hook/island-status.js` é a statusline: repassa `rate_limits` para a ilha e imprime uma linha curta no terminal.
- `src-tauri/` (Rust, Tauri 2) recebe os eventos, controla a janela transparente sempre no topo, decide quando ela pega o mouse e quando some.
- `ui/` é a ilha e a janela de configurações, sem bundler.

Quatro escolhas que não aparecem só lendo o código:

- O servidor escuta apenas em `127.0.0.1`, exige `Content-Type: application/json` e recusa pedidos com cabeçalho `Origin`. Com isso, um site aberto no navegador não consegue mostrar pedidos de permissão falsos na ilha.
- O uso do microfone vem das sessões de captura do WASAPI, com o `.exe` de cada uma. O registro `CapabilityAccessManager\ConsentStore`, que muitos exemplos usam, parou de ser atualizado no Windows 11 recente.
- O instalador copia os scripts para `~/.claude/hooks/` e os hooks chamam essa cópia, então mudar a pasta do projeto de lugar não quebra nada.
- Comandos rodados de dentro do app Claude para Windows (pacote MSIX) têm o `AppData` redirecionado, e a ilha instalada por lá não aparece no logon. Instale com dois cliques no setup ou por uma tarefa do Agendador.

Diagnóstico: `claude-island.log` na pasta temporária (`%TEMP%` no Windows, `$TMPDIR` no Mac, `/tmp` no Linux), zerado a cada abertura.

## Compilar

Precisa de [Rust](https://rustup.rs) e do [Tauri CLI](https://v2.tauri.app/reference/cli/) (`cargo install tauri-cli --version "^2"`).

```powershell
cd src-tauri
cargo tauri dev     # desenvolvimento
cargo tauri build   # instalador em src-tauri/target/release/bundle/nsis
```

Para testar sem o Claude Code, com a ilha aberta:

```powershell
node test/simulate.js
```

Para ligar ou desligar os hooks à mão:

```powershell
node install-hooks.js
node install-hooks.js --uninstall
```

## Estrutura

```
brand/          logo, banner e ícones
hook/           hook e statusline do Claude Code
src-tauri/      app em Rust (Tauri 2) e instalador NSIS
ui/             ilha e janela de configurações
test/           simuladores de sessão, permissão e tarefa agendada
preview/        protótipo visual dos estados
install-hooks.js
autostart.ps1
```

## Aviso

Projeto pessoal, sem ligação com a Anthropic. "Claude" e "Claude Code" são marcas da Anthropic.

## Licença

[MIT](LICENSE)
