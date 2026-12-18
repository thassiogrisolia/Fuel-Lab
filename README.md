# Fuel Lab v1.4

[Abastecimentos](https://thassiogrisolia.github.io/Fuel-Lab/) · Desenvolvido por Thassio Grisólia

Interface pública. Os dados e os anexos ficam no IndexedDB do navegador nesta origem. Use um perfil de navegador pessoal e mantenha backups protegidos. Não publique notas, comprovantes, HTML da v0.1 ou backups neste repositório.

A importação local aceita o registro incorporado ao HTML 0.1 e backups JSON. Novos lançamentos não são sincronizados. Use o backup para levar registros a outro navegador. A leitura do DANFE é auxiliar e não valida assinatura fiscal.

Bibliotecas locais de cdnjs/cdnjs: pdf-lib 1.17.1 e PDF.js 4.10.38. Licenças em vendor/.

## NF-e e PDFs

A câmera ou a foto lê o código de barras da NF-e modelo 55. A chave é validada no dispositivo. A consulta assistida copia a chave e abre o Portal da NF-e, onde o usuário cola a chave e conclui a verificação. Não há download automático de XML. A foto não substitui o DANFE ou o comprovante.

O PDF de documentos contém todas as páginas do DANFE e a imagem da Ticket Log. O resumo pode ser lido na tela e exportado separadamente. Os dados locais da versão 0.2 são mantidos.

Padrões de barras do JsBarcode 3.11.6 (MIT), licença em vendor/.
