# Editor GP-5 / GP-50

Feito por **David Falcão Neto** · [Instagram](https://www.instagram.com/davidfalcaoneto/) · [LinkedIn](https://www.linkedin.com/in/davidfalcaoneto/) · [GitHub](https://github.com/davidfalcaoneto) · [☕ Buy me a coffee](https://buymeacoffee.com/davidfalcaoneto)

Projeto independente, não oficial: sem vínculo com a Valeton.

Editor de presets para as pedaleiras Valeton GP-5 e GP-50, com edição em massa.
Roda no navegador (Chrome ou Edge) e conversa com a pedaleira pelo USB (Web MIDI) ou pelo Bluetooth (Web Bluetooth).

## Como abrir

**Online:** https://davidfalcaoneto.github.io/Editor_GP-5_GP-50/ — abra no Chrome ou no Edge (computador ou Android) e clique em USB ou Bluetooth. Não precisa instalar nada.

**No seu computador:**

Clique duas vezes em **Abrir Editor.bat** (ou, no VS Code, aperte F5). Deixe a janela preta aberta enquanto usa o editor.

Pelo terminal: `python iniciar.py` (no Mac: `python3 iniciar.py`). Abre `http://localhost:8050` no Chrome. Web MIDI não funciona abrindo o `index.html` direto (file://).

## Como usar

Layout inspirado no editor [rvalladares.com/gp5/gpeditor](https://rvalladares.com/gp5/gpeditor/). Cinco telas:

- **Editor** — um preset por vez. Conecte por **USB** ou **Bluetooth** no topo; o preset ativo da pedaleira abre sozinho e fica **ao vivo**: tudo que você muda soa na hora (fica na memória de trabalho até salvar).
  - No alto, o menu das telas (Editor, Biblioteca, Pedaleira, Ao vivo); abaixo, a conexão e os presets: setas ‹ › (ou as teclas ← → e PgUp/PgDn), os dois presets antes e os dois depois do atual para abrir com um clique, e a lista completa no meio.
  - **Cadeia de sinal:** cada bloco aparece como o equipamento — pedal (com a cor do modelo quando o nome diz uma cor), rack (N→S), cabeçote (AMP) e caixa (CAB). Clique num bloco para editar; duplo clique liga/desliga (teclas 1…0); arraste NR, PRE, MOD, DLY e RVB para mudar a ordem (o núcleo DST·N→S·AMP·CAB·EQ é fixo, como na pedaleira). Com o N→S ligado, AMP e CAB aparecem riscados (a pedaleira os ignora).
  - **Desenho do bloco selecionado** (ao lado dos knobs, na mesma altura): amp sobre a caixa para AMP e CAB (cores da família que inspirou cada modelo, sem logotipos, e o número de falantes do gabinete), pedal para PRE/DST/NR/MOD/DLY/RVB, equalizador gráfico para o EQ e rack para o N→S. Os knobs do desenho mostram os nomes e as posições reais dos parâmetros; clicar no footswitch liga/desliga o bloco.
  - **Bloco:** o nome do modelo é um **menu suspenso** que abre sobre os knobs, com busca e todos os modelos do bloco que a pedaleira conectada tem; liga/desliga e parâmetros em **knobs** — arraste (para cima ou para a direita aumenta; Shift = ajuste fino), use a roda do mouse ou as setas do teclado, duplo clique volta ao valor padrão, e o número embaixo aceita digitar. O Time do delay pode ser em ms ou sincronizado com o BPM (1/4, 1/8 pont. …).
  - **Tempo:** TAP (barra de espaço), BPM. Com o delay sincronizado (ou na GP-50) muda o BPM do preset; com o delay em ms (GP-5), ajusta o Time do delay em 1/4, 1/8 ou 1/8 pontuada.
  - **Nível:** volume do preset e o slot dele.
  - **CTL:** quais blocos cada CTL liga/desliga (GP-5: um CTL; GP-50: CTL 1 e CTL 2). Os blocos no CTL aparecem marcados na cadeia.
  - **Salvar na pedaleira** grava no slot ativo, com nome de até 10 caracteres, e confere relendo o slot. Um arquivo aberto vai para a pedaleira com "Tocar no slot NN" e depois Salvar.
  - A barra de baixo (só no Editor) age no preset aberto: **Salvar na pedaleira**, **Salvar em arquivo** (formato original, GP-5 ou GP-50), Desfazer (Ctrl/Cmd+Z) e Descartar alterações.
- **Biblioteca** — uma linha de ações em grupos: **Abrir** (arquivos `.prst`, pasta inteira, ou arrastar), **Ler da pedaleira** (vários slots) e **Com os selecionados**: Salvar em arquivos (convertendo GP-5 ↔ GP-50) e Salvar na pedaleira (cada um no slot dele, com backup e conferência). Os botões têm o mesmo nome dos do Editor; a diferença é o alvo: no Editor, o preset aberto; na Biblioteca, os selecionados. **Edição em massa** nos selecionados, sempre com prévia:
  - renomear (modelo com `{nome}`, `{slot}`, `{n}`, localizar/substituir, maiúsculas/minúsculas);
  - copiar um bloco do preset aberto no Editor para todos, opcionalmente só onde o bloco usa certo modelo;
  - ajustar um parâmetro (definir ou somar) em todos que usam um modelo;
  - ligar/desligar um bloco;
  - CTL: definir, adicionar ou tirar blocos do CTL 1 ou 2 (a coluna CTL da tabela mostra o que cada preset usa).
- **Pedaleira** — backups da sessão, User IRs e SnapTones (e quais presets usam cada um), nomes dos 100 slots e o log das mensagens que a pedaleira manda.
- **Foot controller** — configura o **M-Vave Chocolate Plus** pelo USB (chave lateral em **U**) e mostra o passo a passo para ligá-lo **direto na pedaleira por Bluetooth**, sem computador (chave em **H**).
  - Até 8 grupos de 4 botões. Cada botão pode ir para um preset, ligar/desligar um bloco (alternando a cada pisada), alternar entre dois volumes ou ter funções diferentes ao pisar e ao segurar. **Preencher** distribui presets em sequência por todos os botões.
  - Botões já programados com CC (0 = preset, 7 = volume, 73/74 = BPM) são reconhecidos, e **Converter para Bluetooth** os troca por SysEx com a mesma função.
  - Conectar só lê. **Gravar no foot** manda apenas o que mudou e confere relendo. A configuração encontrada na primeira conexão fica guardada no navegador (**Voltar ao que era**), e dá para salvar e abrir cópias `.fcp`.
  - "Preset anterior/próximo" não está disponível: por Bluetooth a pedaleira só aceita SysEx, e não se conhece uma SysEx para isso.
- **Ao vivo** — tela de palco para tablet (pensada para 7" deitado) ou celular: ocupa a tela toda, com o número e o nome do preset grandes, um botão por bloco com o desenho do equipamento — pedal, rack, amp ou caixa, como na cadeia do Editor (toque liga/desliga), **CTL 1/CTL 2** (fazem o mesmo que o botão da pedaleira: invertem os blocos do CTL) e **TAP**. Troca de preset com ‹ ›, deslizando o dedo sobre o nome, ou com PgUp/PgDn e as setas (pedais de virar página por Bluetooth). **Bancos** (logo abaixo do preset, com mais destaque que os efeitos): dois bancos (A e B) com 4 botões cada, que levam direto a um preset escolhido; ✎ escolhe o preset de cada botão (fica guardado no navegador do aparelho, separado para GP-5 e GP-50). Tem botão de tela cheia, e a tela não apaga enquanto o modo está aberto. Como no Editor, as mudanças ficam na memória de trabalho: o ponto laranja indica preset alterado e não salvo.

**Acompanhar a pedaleira** (opção no topo): trocar de preset, mexer em knob, ligar/desligar bloco ou mudar a ordem na própria pedaleira aparece no editor na hora. Se o preset tem alterações suas não salvas, elas são mantidas.

No Bluetooth, desconecte antes o app do celular. No Mac, o Chrome precisa de permissão em Ajustes do Sistema → Privacidade e Segurança → Bluetooth. Tema claro, escuro ou automático no botão ◐.

## Estrutura

| Pasta | Conteúdo |
|---|---|
| `app/` | o editor (HTML/CSS/JS sem build) |
| `app/js/` | `preset.js` (blocos do .prst), `bulk.js` (edição em massa), `device.js` (pedaleira: ao vivo, salvar, gravar), `choco.js` (tela do foot controller), `main.js` (interface) |
| `app/lib/` | formato .prst e protocolo (USB e Bluetooth); parte do código vem do trabalho de [drewmerc302/valeton-gp50](https://github.com/drewmerc302/valeton-gp50) (MIT) |
| `app/data/` | catálogo de efeitos da GP-5 e da GP-50 (mesma origem) |
| `conversor/` | conversor GP-50 → GP-5 em Python (linha de comando) |
| `tests/` | `node tests/test_bulk.mjs` — testa com os presets de fábrica, que ficam fora do repositório em `../gp5/Presets` e `../gp50/Presets`; `node tests/test_ble.mjs` — pacotes Bluetooth; `node tests/test_chocolate.mjs` — foot controller contra um Chocolate Plus simulado; `node tests/test_device.mjs` — ao vivo, salvar e gravar contra a pedaleira simulada (`tests/fake_pedal.js`) |

## Protocolo — o que já foi confirmado (GP-5 por USB em 29/10/2026; GP-50 por USB em 09/11/2026)

- Leitura dos 100 nomes (SysEx seletor `0x40`) e do preset ativo (`0x41`): ok, byte a byte igual aos arquivos. Na lista de nomes, o slot é a **posição** do registro (20 bytes cada); o número que vem dentro do registro pode estar trocado (numa GP-50 vieram 14↔15) e não é usado.
- **A GP-5 ignora Program Change pelo USB.** Trocar de preset funciona com a SysEx `[0x11, 0x43, slot]` ou com CC#0 = slot. O editor usa a SysEx nas duas pedaleiras (`app/lib/webmidi_device.js`); na GP-50 ela também funciona pelo USB (testado em 09/11/2026).
- Leitura dos nomes de SnapTones (`0x24`: 80 registros, 0–49 de fábrica, 50–79 do usuário) e User IRs (`0x20`: 20 registros): ok.
- Edição ao vivo (memória de trabalho, nada é gravado): modelo `[0x11,0x47, bloco u32, bloco u32, fxid u32]` (parâmetros voltam ao padrão), parâmetro `[0x11,0x48, bloco u32, algId u32, float32]`, liga/desliga `[0x11,0x49, bloco u32, 0|1 u32]`. Trocar de preset descarta as edições. Na GP-50 esses comandos, ordem, volume e BPM funcionam igual (testado por USB em 09/11/2026).
- Slot ativo: pedido `[0x12, 0x43]`, resposta `[0x12, 0x43, slot, …]`.
- **Bluetooth:** a pedaleira usa o serviço BLE-MIDI padrão (`03b80e5a-…`, característica `7772e5db-…`) com as **mesmas** SysEx do USB, em pacotes `80 80 F0 … F7` (formato do gp5-wc, que funciona na GP-5). As mensagens espontâneas da pedaleira chegam como `[0x12, comando, …]` (ex.: `[0x12, 0x43, slot]` ao trocar de preset). O transporte está em `app/lib/webmidi_device.js` (`connectBle`).
- Comandos da memória de trabalho usados pelo editor rvalladares (que funciona na GP-5 por Bluetooth e USB): CTL `[0x11,0x4D, ctl, bloco, 0|1]` (GP-5), ordem `[0x11,0x44, 10 bytes]`, volume `[0x11,0x42, 01 20 00 00, vol u32]`, BPM `[0x11,0x42, 02 20 04 00, bpm u32]` e **salvar** `[0x11,0x4A, slot u32, nome 10 bytes]`. A pedaleira avisa o que se mexe nela com `[0x12, comando, …]` espelhando esses comandos (`0x48` parâmetro, `0x49` liga/desliga, `0x44` ordem, `0x47` modelo, `0x43` troca de preset; pelo USB a troca vem como `[0x12, 0x1B]`, sem o número).
- **CTL na GP-50 é diferente:** `[0x11,0x4D, CTL1 u32, CTL2 u32]` — as duas máscaras inteiras (bits 0–9 = blocos na ordem NR, PRE, DST, AMP, CAB, EQ, MOD, DLY, RVB, N→S). Mandar o formato da GP-5 faz a GP-50 copiar os bytes do comando para as máscaras e estraga o CTL do preset (era a causa dos erros ao configurar CTL e ao salvar). Os bits acima do 9 variam de preset para preset e a pedaleira os mantém; o editor os preserva. Os 2 bytes depois das máscaras (`05`/`06`) são o estado de cada botão (invertem a cada pisada), não configuração. Tap tempo (segurar A) só muda o BPM, e o modo de passagem de presets (segurar B) não fica no preset. A GP-50 não avisa quando o CTL é mudado na própria pedaleira (testado em 09/11/2026).
- O salvar `0x4A` grava a memória de trabalho no slot pedido (nome e efeitos) e a pedaleira passa para esse slot. Por isso o editor confere o slot ativo (`[0x12, 0x43]`) ao abrir um slot e antes de salvar: se a pedaleira estiver noutro, não grava.
- Gravação: na **GP-5** o editor carrega o preset na memória de trabalho e usa o salvar nativo `0x4A` (a importação `0x1D` do Valeton Suite falhou na GP-5 no slot 31). Na **GP-50**, gravar em lote usa `0x1D` (confirmado na pedaleira), **exceto no slot 0**: ali a GP-50 confirma a importação mas não grava nada, e o editor usa o `0x4A`. Salvar no Editor usa `0x4A` nas duas.
- Nos presets de fábrica da GP-5 o Time do delay às vezes vale 1…10 (abaixo do mínimo de 20 ms): é a figura sincronizada com o BPM do preset (0 = 1/1 … 10 = 1/16). Ou seja, a GP-5 também guarda BPM por preset.

## Chocolate Plus: protocolo

Escrito a partir da documentação da comunidade (links nos agradecimentos), sem copiar código. Implementação e formato das mensagens em `app/lib/chocolate.js`.

- A configuração são 23646 bytes. O editor usa o modo 3 (Advanced Custom): registro do grupo *g* e botão *b* em `93 + 417·(4·g + b)` = comportamento (0 = uma função, 1 = alterna A/B, 4 = pisar/segurar), 16 mensagens A, 16 mensagens B, SysEx A (128 bytes) e SysEx B (128 bytes; o primeiro byte é o tamanho). Uma SysEx por função.
- Defeito do firmware: uma página de 256 bytes gravada inteira de uma vez não é apagada antes. O editor grava pedaços de até 128 bytes que não atravessam páginas.
- O Chocolate comum (sem Plus) tem outra memória e é recusado.

## GP-5 × GP-50: diferenças de efeitos

Todos os modelos da GP-5 existem na GP-50, com os mesmos bytes: um preset da GP-5 vai para a GP-50 sem trocar nada.

A GP-50 tem quatro modelos que a GP-5 não tem. Ao converter para a GP-5 (salvar em arquivo, tocar ou gravar na pedaleira), o editor troca cada um pelo equivalente mais próximo e avisa o que trocou (`app/js/equivalents.js`):

| Bloco | Na GP-50 | Na GP-5 vira | Observação |
|---|---|---|---|
| PRE | **C-Wah** (Dunlop Cry Baby, wah de pedal) | **Toucher** (wah que segue a palhetada), com o mesmo Range e Q e Mix 100 | a GP-5 não tem wah de pedal |
| PRE | **AC Sim** (simulador de violão) | bloco desligado | sem equivalente; o som de violão vem do AMP **AC Pre1/AC Pre2**, que existe nas duas |
| CAB | **AC** (gabinete de violão) | bloco desligado | nos presets acústicos de fábrica (31–35) ele já vem desligado, então o som não muda |
| CAB | gabinete acústico `0x0a00003d` (sem nome nos catálogos) | bloco desligado | idem |

O resto do preset (outros blocos, ordem, nome, volume, BPM, CTL 1) fica igual. O CTL 2 só existe na GP-50.

Diferenças que **não** atrapalham a conversão:

- **Sync dos delays e modulações:** a GP-50 mostra um parâmetro "Sync" (sincronizar com o BPM) em 21 efeitos (delays, modulações e o Crier). A GP-5 grava a mesma coisa do mesmo jeito (no delay, Time = figura rítmica, 0 = 1/1 … 10 = 1/16, e o parâmetro "Sync" = 1); só o catálogo dela não mostra o "Sync". Os presets de fábrica sincronizados são idênticos byte a byte nas duas.
- **Detune** mostra a unidade "cents" só na GP-50.
- **CTL**: a GP-5 tem um CTL, a GP-50 tem dois, e o comando para configurá-los é diferente (veja Protocolo).

## Pendências conhecidas

- **Pedal de expressão (GP-50):** a configuração fica nos registros 3 a 10 do bloco de ajustes do preset, mas todos os presets de fábrica têm os mesmos valores (3=0 4=0 5=100 6=0 7=0 8=100 9=0 10=0), então não dá para saber o que cada um significa. Para decodificar: exportar do Valeton Suite (ou da GP-50) o mesmo preset duas ou três vezes, mudando só uma coisa do EXP de cada vez (destino, mínimo, máximo), e comparar.

- **Foot controller, falta confirmar no aparelho:** ler e gravar já funcionou num Chocolate Plus de verdade (firmware 012, 30/12/2026: 91 gravações confirmadas e releitura idêntica). Falta conferir depois de desligar e religar, confirmar os CC 73/74 (BPM) e testar a ligação por Bluetooth dele com a GP-50 e a GP-5.

- **Falta confirmar no aparelho:** o Bluetooth na GP-5; na GP-5, o salvar `0x4A` feito por este editor e o comando de BPM. Na GP-50 por USB, salvar, gravar em lote e todos os comandos ao vivo já foram testados; pelo Bluetooth, gravar no slot 0 (trocar de slot, carregar ao vivo, salvar `0x4A` e conferir relendo) funcionou em 19/11/2026.
- **Acompanhar a pedaleira pelo USB:** pelo USB a pedaleira avisa a troca de preset (`[0x12, 0x1B]`) e o salvar; a GP-50 não avisa mudanças de CTL feitas nela. Se ela manda também knobs pelo USB, o log da aba Pedaleira mostra.

- **Enviar IR (.wav) e NAM para a pedaleira:** o protocolo de envio não é público. A conversão NAM → SnapTone é feita por código proprietário do Valeton Suite. Para avançar é preciso capturar o tráfego USB do Suite enviando um IR e um NAM.

- O conversor de linha de comando (`conversor/`) não troca os modelos exclusivos da GP-50 (veja a seção abaixo); use o editor para converter.

## Licença

MIT — veja [LICENSE](LICENSE). Os arquivos de `app/lib/` e `app/data/` aproveitam o trabalho de [drewmerc302/valeton-gp50](https://github.com/drewmerc302/valeton-gp50), também MIT.

## Inspiração e agradecimentos

Este editor se inspirou no que a comunidade já produziu sobre as pedaleiras Valeton:

- [rvalladares.com/gp5/gpeditor](https://rvalladares.com/gp5/gpeditor/) — editor web da GP-5/GP-50: inspirou o layout e mostrou os comandos de edição ao vivo e de salvar no slot.
- [helvecioneto/gp5-wc](https://github.com/helvecioneto/gp5-wc) — controlador web da GP-5: inspirou a conexão por Bluetooth.
- [OpenChocolate](https://github.com/majabojarska/OpenChocolate), [chocolate-cli](https://github.com/jones12ax7/chocolate-cli) e [dtnprt/chocolate](https://dtnprt.github.io/chocolate/) — estudos da memória e do protocolo do Chocolate Plus.
- [rvalladares.com/gp5](https://rvalladares.com/gp5/gp50-bt-chocolateplus) — guia da ligação por Bluetooth e lista de SysEx.
- [drewmerc302/valeton-gp50](https://github.com/drewmerc302/valeton-gp50) — estudo do formato .prst e do protocolo USB, cujo código (MIT) é usado em `app/lib/` e `app/data/`.

