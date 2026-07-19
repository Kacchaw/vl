# Como gerar o APK e os EXEs no GitHub

## Parte 0 — configurar a assinatura comercial Android

Faça esta parte uma única vez. Ela permite que futuras versões sejam instaladas como atualização, sem apagar a anterior.

1. Extraia o ZIP `vertice-kit-proprietario-aplicativos-v4.0.0.zip` e mantenha-o fora do repositório.
2. No seu repositório do GitHub, abra **Settings**.
3. Na lateral, abra **Secrets and variables > Actions**.
4. Clique em **New repository secret**.
5. Crie cada segredo abaixo. Use o nome indicado e copie como valor todo o conteúdo do arquivo correspondente no kit proprietário:
   - `FLUXO_ANDROID_KEYSTORE_BASE64` — arquivo `assinatura-android/01-keystore-base64.txt`;
   - `FLUXO_ANDROID_STORE_PASSWORD` — arquivo `assinatura-android/02-store-password.txt`;
   - `FLUXO_ANDROID_KEY_ALIAS` — arquivo `assinatura-android/03-key-alias.txt`;
   - `FLUXO_ANDROID_KEY_PASSWORD` — arquivo `assinatura-android/04-key-password.txt`.
6. Confira os quatro nomes. Eles devem estar escritos exatamente como acima.

Os valores ficam protegidos nos segredos do GitHub. Não cole esses conteúdos em arquivos do repositório, conversas ou capturas de tela.

## Parte 1 — criar o repositório

1. Entre em `github.com` e clique no botão **+** no alto da tela.
2. Clique em **New repository**.
3. Em **Repository name**, escreva `vertice-aplicativos`.
4. Selecione **Public** para usar a automação pública e não enviar nenhum segredo.
5. Não marque a criação automática de README, licença ou `.gitignore`.
6. Clique em **Create repository**.

## Parte 2 — enviar o projeto

1. Extraia o ZIP `vertice-aplicativos-android-windows-v4.0.0.zip`.
2. No repositório vazio, clique em **uploading an existing file**.
3. Abra a pasta extraída `vertice-aplicativos-v4.0.0`.
4. Arraste para a página os arquivos e pastas que estão dentro dela.
5. O navegador aceita até 100 arquivos por envio. Se houver mais, faça primeiro `android` e `web`, depois envie o restante em novos lotes.
6. Nenhum arquivo deste projeto ultrapassa o limite de 25 MiB por arquivo do envio pelo navegador.
7. Confirme que `.github`, `android`, `desktop`, `web`, `package.json` e `package-lock.json` foram incluídos.
8. Em **Commit changes**, escreva `Cria aplicativos Android e Windows`.
9. Clique em **Commit changes**.

Se o navegador não aceitar as pastas de uma só vez, use **Add file > Upload files** por partes, sempre preservando os nomes das pastas. A pasta oculta `.github` é indispensável.

## Parte 3 — executar a geração

1. Abra a aba **Actions** do repositório.
2. Se aparecer um aviso, clique em **I understand my workflows, go ahead and enable them**.
3. Na coluna esquerda, escolha **Gerar aplicativos Android e Windows**.
4. Clique em **Run workflow** e depois no botão verde **Run workflow**.
5. Aguarde os dois trabalhos ficarem verdes: **Criar APK Android** e **Criar EXEs Windows**.

Um círculo amarelo significa que ainda está trabalhando. Um X vermelho indica erro; abra o trabalho vermelho para ver a etapa que falhou.

## Parte 4 — baixar os aplicativos

1. Abra a execução verde mais recente.
2. Desça até a seção **Artifacts**.
3. Baixe `Vertice-Android-v4.0.0`.
4. Baixe `Vertice-Windows-v4.0.0`.
5. Extraia os dois ZIPs baixados.

O primeiro contém o APK. O segundo contém o instalador e o executável portátil do Windows.

## Instalar no Android

1. Envie `Vertice-Android-COMERCIAL-v4.0.0.apk` ao celular.
2. Abra o arquivo no celular.
3. Se o Android pedir, autorize **Instalar apps desconhecidos** somente para o aplicativo usado para abrir o APK.
4. Toque em **Instalar** e depois em **Abrir**.

Use para clientes somente o arquivo marcado como `COMERCIAL`. Se o arquivo estiver marcado como `TESTE`, os quatro segredos não foram configurados e ele serve apenas para conferir o funcionamento.

Todas as atualizações comerciais devem usar o mesmo arquivo de assinatura do kit proprietário. Se ele for perdido, uma versão nova não poderá atualizar a instalada anteriormente.

## Instalar no Windows

- Use `Vertice-Windows-Instalador-4.0.0.exe` para a instalação comum.
- Use `Vertice-Windows-Portatil-4.0.0.exe` quando não quiser instalar.

Como os EXEs não usam um certificado comercial pago, o Windows pode exibir o SmartScreen. Nesse caso, confira que o arquivo veio do seu próprio GitHub e clique em **Mais informações > Executar assim mesmo**.

## Gerar uma atualização

1. Envie os arquivos da nova versão ao mesmo repositório.
2. Abra **Actions > Gerar aplicativos Android e Windows**.
3. Execute **Run workflow** novamente.
4. Baixe os novos arquivos em **Artifacts**.

Os artefatos permanecem disponíveis por 30 dias. Guarde uma cópia dos instaladores em local seguro.
