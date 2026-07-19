# Vértice 4.0.0 — aplicativos Android e Windows

Este projeto gera os aplicativos Vértice para Android e Windows sem servidor, API paga ou mensalidade obrigatória.

**Vértice** é o ponto em que caminhos se encontram e ganham direção. O símbolo em “V” termina em um ponto luminoso: a identidade comum que une vida pessoal, trabalho autônomo e gestão empresarial.

Ele gera três arquivos:

- `Vertice-Android-COMERCIAL-v4.0.0.apk` para celulares e tablets Android;
- `Vertice-Windows-Instalador-4.0.0.exe` para instalar no Windows;
- `Vertice-Windows-Portatil-4.0.0.exe` para usar no Windows sem instalação tradicional.

Os dados continuam locais no aparelho. O primeiro uso cria usuário e senha; a senha não é salva nem enviada, e os dados ficam criptografados. As experiências Vértice Pessoal, Pro e Gestão, objetivos e metas, gráficos interativos e tutorial acompanhado estão incluídos.

## Três experiências realmente diferentes

| Público | Experiência e módulos principais |
| --- | --- |
| Vértice Pessoal | Visual leve e espaçoso, finanças e objetivos pessoais. Não mostra vendas, clientes comerciais, estoque, produção nem Agente IA. |
| Vértice Pro | Estrutura de trabalho com metas, financeiro, clientes, serviços, recebimentos e Agente IA. Não mostra estoque nem produção. |
| Vértice Gestão | Painel executivo com metas e indicadores, financeiro, vendas, clientes, produtos, estoque, fornecedores, produção e Agente IA. |

O perfil pode ser trocado depois sem apagar os dados. O tutorial muda junto e explica apenas o que faz sentido para o público escolhido.

## O caminho mais fácil

Você não precisa instalar compiladores no computador. Envie este projeto para o GitHub e a automação incluída criará o APK e os EXEs.

Abra o arquivo `COMO-GERAR-APK-E-EXE-NO-GITHUB.md` e siga cada tela.

Para vender o Android e permitir atualizações futuras, configure antes os quatro segredos do novo kit proprietário. Sem esses segredos, o GitHub gera um APK claramente marcado como `TESTE`.

## Antes de trocar do site para o app

O site e os aplicativos guardam os dados em espaços separados. Faça esta migração:

1. Abra o Fluxo IA antigo no navegador.
2. Entre em **Mais > Configurações**.
3. Toque em **Criar backup** e guarde o arquivo JSON; o Vértice aceita esse backup antigo.
4. Instale e abra o novo aplicativo.
5. Crie seu usuário e sua senha local.
6. Escolha o mesmo tipo de perfil usado anteriormente.
7. Entre em **Mais > Configurações > Restaurar backup**.
8. Escolha o JSON e confirme os totais e cadastros.

Não há recuperação de senha por e-mail, porque não existe servidor nem conta na nuvem. Se a senha for esquecida, a redefinição apaga os dados locais. Guarde backups em local protegido: o arquivo JSON exportado é legível e deve ser tratado como documento confidencial.

Leia também `MIGRAR-DADOS-DO-SITE.md`.

## Sem custo obrigatório

A distribuição direta pelo APK e pelos EXEs não exige loja nem servidor. O aplicativo continua funcionando offline. Publicar em lojas oficiais ou remover alertas de assinatura do Windows pode envolver taxas de terceiros e não é necessário para usar ou vender diretamente.

## Segurança do proprietário

Este projeto de geração pode ir para um repositório público: ele não contém chave privada. O identificador Android e as chaves internas antigas foram mantidos apenas para permitir atualizações e migração de dados. Nunca envie o kit proprietário, a chave privada de licenças, o arquivo `.jks` ou os arquivos de segredos Android para um repositório público.
