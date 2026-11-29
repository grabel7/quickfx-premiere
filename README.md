# QuickFX — Console Compacto para Adobe Premiere Pro (Estilo Excalibur)

Um console ultra-compacto (`380 × 44px`) e clean para o **Adobe Premiere Pro**, modelado diretamente na arquitetura do **Excalibur** (Knights of the Editing Table):
- **Barra minimalista que expande sob demanda:** ao abrir, aparece apenas a barra limpa de busca; conforme você digita (ou aperta `↓`), a lista de sugestões desliza para baixo e a janela se ajusta automaticamente.
- **Atalho configurável dentro do próprio plugin:** um serviço em segundo plano escuta a tecla escolhida por você na aba **Geral** de **QuickFX Settings** (padrão: `Alt + Space`) — sem precisar configurar nada nos menus do Premiere.

---

## Instalação no Windows

1. Execute o instalador no PowerShell:
   ```powershell
   powershell -ExecutionPolicy Bypass -File .\install-windows.ps1
   ```
2. **Reinicie o Adobe Premiere Pro** caso já esteja aberto.
3. Pressione **`Alt + Espaço`** dentro do Premiere Pro para abrir/fechar o QuickFX instantaneamente!

---

## Como mudar a tecla que ativa o console

1. Abra as configurações clicando no ícone de engrenagem (**⚙**) no canto direito da barra do QuickFX — ou pelo menu **Janela → Extensões → QuickFX Settings** (ou digitando `config` no próprio console).
2. Na aba **Geral**, clique no campo **Abrir / Fechar QuickFX**.
3. Pressione a tecla ou combinação desejada (ex.: `Alt + Space`, `Ctrl + Space`, `Ctrl + Shift + E`, `F1`, `` ` ``).
4. Clique em **OK** — o novo atalho passa a funcionar na hora, sem reiniciar o Premiere!

---

## Atalhos dentro do Console

| Tecla | Ação |
| --- | --- |
| Seu atalho (padrão `Alt + Espaço`) | Abre / fecha o console |
| Digitar texto | Busca fuzzy instantânea em Presets, Efeitos de Vídeo/Áudio, Transições e Ações |
| `↓` (com barra vazia) | Expande a lista para navegar pelos Favoritos e Presets |
| `↑` / `↓` | Navegar pelos resultados |
| `Enter` | Aplicar efeito/preset e fechar o console automaticamente |
| `Shift + Enter` | Aplicar e manter o console aberto (para empilhar vários efeitos) |
| `Ctrl + F` | Favoritar / desfavoritar item selecionado (`★`) |
| `Esc` | Fechar o console |

---

## Presets personalizados

Na aba **Presets** do **QuickFX Settings**, clique em **+ Capturar do Clipe Selecionado** para salvar todos os efeitos e parâmetros de qualquer clipe da sua timeline como um preset instantâneo no console.
