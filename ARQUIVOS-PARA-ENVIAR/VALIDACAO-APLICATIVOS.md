# Validação técnica — Vértice 4.0.0

Data: 18 de julho de 2026

## Resultado

- 119 verificações específicas de autenticação, criptografia, objetivos e metas, perfis, Android, Windows, assinatura comercial e integração nativa: aprovadas;
- sintaxe dos arquivos JavaScript nativos: aprovada;
- estrutura do workflow do GitHub: aprovada;
- sincronização do Capacitor com os cinco plugins Android: aprovada;
- chaves privadas e arquivos de assinatura no pacote público: nenhum encontrado;
- código da interface universal 3.4.0 usado como base: 439 verificações aprovadas antes da conversão.

## O que a automação valida e gera

- Android com Capacitor, Android 7 ou superior, versão 4.0.0 e identificador preservado `br.com.fluxoia.app` para permitir atualização;
- Windows 64 bits com Electron, isolamento de contexto, sandbox e salvamento nativo;
- APK Android comercial com assinatura permanente quando os quatro segredos privados estão configurados;
- APK claramente marcado como teste quando a assinatura proprietária não está configurada;
- EXE instalador e EXE portátil para Windows;
- usuário e senha locais, PBKDF2 com SHA-256, dados em AES-GCM, bloqueio por inatividade e limite de tentativas;
- interfaces, módulos, ações e tutorial próprios para Vértice Pessoal, Pro e Gestão;
- objetivos pessoais, metas profissionais e indicadores empresariais com tarefas, marcos e atualização ligada aos dados;
- Agente IA e respectivas configurações removidos do perfil Pessoal e disponíveis somente em Pro e Gestão;
- identidade visual Vértice e ícones Android/Windows atualizados sem trocar a assinatura do Android;
- tutorial acompanhado e gráficos interativos preservados;
- backup JSON e CSV usando o seletor nativo de arquivos.

## Limite deste ambiente

Os instaladores finais não foram compilados localmente porque este ambiente não possui o Android SDK nem o compilador Windows. O projeto inclui uma automação reproduzível em `.github/workflows/gerar-aplicativos.yml`, que executa as compilações nos ambientes oficiais Linux/Android e Windows do GitHub e entrega os arquivos em **Artifacts**.
