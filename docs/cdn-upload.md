# 可选 CDN 图片上传（实验）

仅在用户主动调用时上传。`src/publish/cdn-upload.js` 导出异步 `uploadEmbeddedImages(project, session[, {transport}])`，返回 `{project, uploaded}`；原始项目不修改。它检查 `theatre.styles[*].url` 中明确的 PNG、JPEG、GIF、BMP base64 data URL，单张最多 5 MiB，按 MIME 和内容去重。远程 URL 和声音、视频等资源不会被读取或上传。成功后结果副本中相应造型的 `url` 和 `cdn_url` 均改为 CDN 地址；输入作品保留原 data URL。该工具不修改云端作品，也不发布作品。

本机编辑器的不同导入路径对 `url` 和 `cdn_url` 的优先级不同，在线导出路径也会将两者设为 CDN 地址；因此结果副本同步写入两个字段。插件快照恢复会保留非空地址，但不验证远程地址是否可访问；真实上传和在线预览仍未验证。

`session` 包含 `cookie`、`userId` 和 `workId`，后两者是十进制字符串。Cookie 应通过受信的应用在内存中取得并经管道传递，不要放进命令行参数、终端历史、作品或日志。命令行：`node src/cli/cdn-publish-cli.js <输入.bcm4> <新输出.bcm4>`；会话以 JSON 对象从标准输入读取，不在命令行参数提供凭据。推荐由能够安全持有登录会话的本地应用通过子进程 stdin 传入；工具不负责登录，也不会从浏览器提取会话。没有会话时不要构造或猜测凭据。

多实体项目编译可使用 `node src/cli/javascript-project-cli.js --upload-images <模板.bcm4> <项目.json> <新作品.bcm4>`，由受信的父进程将会话 JSON 写入子进程标准输入。该模式先检查输入、输出并完成全部实体编译，然后上传图片，最后原子创建新作品；不加 `--upload-images` 时继续离线编译，也不读取会话。SDK 集成方式是在既有编译结束后显式调用 `await uploadEmbeddedImages(compiledProject, session)`，随后由调用方决定如何保存结果。命令行在内存完成上传后使用临时文件和硬链接创建新输出，不覆盖现有文件；目标文件系统需支持硬链接。

本机镜像中的七牛路径先带会话向固定的 `https://open-service.codemao.cn/cdn/qi-niu/tokens/uploading` 请求短期授权，使用 `filePaths` 和 `projectName=kitten_4`，再向固定的 `https://upload.qiniup.com` 以 multipart 提交文件、key 和短期授权。拒绝重定向，不向响应指定的任意域名发送会话或上传文件；返回的 CDN 地址必须是允许的编程猫静态域名。响应及网络错误仅报告固定错误，不打印服务器响应、会话或短期授权。

离线 mock 测试覆盖端点、参数、去重、成功结果、失败不写输出、已存在目标时不请求网络和凭据不写入作品；真实 CLI 子进程也以测试专用模拟网络验证离线默认、编译失败和目标已存在时不上传、上传失败及成功输出。本实现没有进行真实网络上传；实际登录方式、账户权限、服务端当前响应、允许域名和资源可用性均未实测。部分业务可能还需要额外绑定；获得 CDN 地址不代表已发布。上传是云端副作用：即使后续图片或本地写入失败，之前上传的对象仍可能留在云端，不会自动回滚。
