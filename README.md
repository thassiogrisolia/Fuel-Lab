# Fuel Lab v1.6.0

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

## NF-e e PDFs

A câmera ou a foto lê o código de barras da NF-e modelo 55. A chave é validada no dispositivo. A consulta assistida copia a chave e abre a consulta oficial, onde o usuário cola a chave e conclui a verificação. Não há download automático de XML. A foto não substitui o DANFE ou comprovante.

**Gerar DANFE em PDF** fica disponível no cadastro, na revisão e no histórico. O Fuel Lab copia a chave validada ou permite a cópia manual. Escolha [DANFEOnline](https://www.danfeonline.com.br/) ou [Meu Danfe](https://meudanfe.com.br/gerar-danfe), cole a chave no site escolhido e baixe o DANFE completo. O Fuel Lab abre o endereço sem incluir a chave. O DANFEOnline pode pedir certificado e exige extensão no computador para consulta pela chave. O Meu Danfe informa que armazena as notas consultadas e oferece consulta gratuita dos últimos três meses.

No formulário, volte à aba do Fuel Lab e use **Anexar PDF baixado**. Confira o documento antes de salvar. No histórico, use **Revisar** para substituir um anexo. **Consultar na Fazenda** continua disponível separadamente.

O PDF de documentos contém todas as páginas do DANFE e a imagem da Ticket Log. O resumo pode ser lido na tela e exportado separadamente. Os anexos abrem para visualização com opção de download.

Bibliotecas locais: pdf-lib 1.17.1 e PDF.js 4.10.38 (licenças em vendor/), JsBarcode 3.11.6 (MIT). SDK Firebase Web 11.10.0 via CDN oficial.
