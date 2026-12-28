# Fuel Lab v1.8.0

[Abastecimentos](https://thassiogrisolia.github.io/Fuel-Lab/) · Desenvolvido por Thassio Grisólia

O site é público, mas histórico e anexos ficam isolados no projeto Firebase `fuel-lab-42cf5`, na conta Google autorizada. Não publique notas, comprovantes, backups, tokens ou contas de serviço neste repositório.

## Configuração única do Firebase

1. Ative Google Authentication e autorize `thassiogrisolia.github.io`.
2. Crie o Firestore Standard em modo de produção.
3. Pelo console (administrador), em **Dados**, crie a coleção `settings`, documento `owner`, campo `email` (string) igual ao e-mail Google que poderá usar o FL. Não exponha esse valor no repositório.
4. Publique o conteúdo integral de `firestore.rules` em **Regras**. O cliente não pode ler nem alterar `settings/owner`.
5. Entre com essa mesma conta nos dispositivos. A sessão Google é lembrada pelo próprio SDK Firebase no mesmo navegador/perfil; ao reabrir, aguarde a restauração antes de acessar o histórico. Sair encerra o acesso. Limpar dados do site, usar outro perfil ou revogar a sessão exige novo login.

## Migração e funcionamento

No navegador que contém os lançamentos antigos, faça primeiro **Baixar backup local antigo**, depois **Migrar registros deste navegador** e confirme. O IndexedDB original não é excluído nem atualizado. Se já houver backup JSON ou HTML original v0.1, **Importar HTML ou JSON** faz a recuperação diretamente na conta autorizada. A chave NF-e identifica o registro sem duplicidade; registros existentes têm prioridade. O número é atribuído em uma transação central, e revisões concorrentes não sobrescrevem silenciosamente a versão mais nova.

Os anexos são divididos em partes imutáveis de até 240.000 caracteres, com verificação SHA-256 na leitura. Isso evita o limite de tamanho de um documento Firestore e dispensa Cloud Storage pago. Limite por anexo: 20.000.000 caracteres codificados (aprox. 15 MB de arquivo). Alterações e uploads só são confirmados com conexão; a leitura do anexo depende da conexão na primeira abertura. Fragmentos de uploads interrompidos ou de versões antigas podem permanecer no Firestore. Respeite as cotas gratuitas do Spark; a aplicação não ativa faturamento. Baixe backups regularmente.

## DANFE e Ticket Log

1. Em **Novo abastecimento**, clique em **Importar PDF** e selecione o DANFE. O Fuel Lab lê o texto de todas as páginas e procura a chave, a data, o posto, o produto, o volume, o preço, o total e os dados adicionais (placa, motorista e km). Confira os campos e complete o que faltar.
2. Clique em **Tirar foto do comprovante** no celular ou em **Escolher imagem** para usar um arquivo JPG, PNG ou WebP. A prévia mostra a imagem selecionada. O reconhecimento de texto tenta ler o hodômetro, o volume e o valor pago. Placa e condutor lidos no comprovante aparecem para conferência quando disponíveis.
3. Revise os dados e clique em **Salvar abastecimento**. Em **Revisar**, os anexos anteriores são mantidos se você não os substituir.

A leitura de imagens usa Tesseract.js 6.0.1 com modelos de leitura para a foto e para a nota no próprio navegador. O código e o modelo são carregados pelo jsDelivr. Nenhum documento é enviado ao serviço de OCR. Fotos pouco nítidas ou um formato diferente podem exigir correção manual. Os dados do DANFE permanecem separados do comprovante. O hodômetro operacional vem do Ticket Log e pode ser corrigido. O campo Km no DANFE guarda a leitura fiscal, mesmo quando diverge.

Em **Revisar**, **Reler anexos** permite preencher lacunas de registros antigos e conferir o hodômetro. Os campos já preenchidos do registro são preservados. A leitura não altera o histórico até salvar. Para digitar imediatamente, clique em **Parar leitura e preencher manualmente**.

Se o PDF não tiver texto legível, digite a chave ou use **Ler código de barras da NF-e**. A leitura das barras é independente da foto do comprovante. A consulta na Fazenda continua opcional. Não é necessário acessar um gerador externo ou autorizar a leitura de pastas.

O PDF de documentos contém todas as páginas do DANFE e a imagem da Ticket Log. O resumo pode ser lido na tela e exportado separadamente. Os anexos abrem para visualização com opção de download.

Bibliotecas locais: pdf-lib 1.17.1 e PDF.js 4.10.38 (licenças em vendor/), JsBarcode 3.11.6 (MIT). SDK Firebase Web 11.10.0 via CDN oficial.

Quando o Km não é reconhecido, o leitor amplia e realça a foto. Se a segunda leitura falhar, confira o comprovante e digite o Km ou confirme o valor da nota apenas se coincidir.

## Consumo e custos

O gráfico por placa calcula a distância pelos hodômetros operacionais consecutivos. Para estimar rendimento e custo por quilômetro, usa os litros fiscais e o valor pago no fim do intervalo, supondo tanques cheios sem abastecimentos omitidos.
