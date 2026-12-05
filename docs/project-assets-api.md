# 角色、场景和造型管理 API

`src/project/project-assets.js` 导出 `listAssets(project)` 与 `applyAssetOperations(project, operations)`。后者按顺序在输入作品的深拷贝上处理，返回 `{project, results}`；出错不会改变输入作品，也不会写磁盘。调用方负责保存到新文件。`kind` 是 `actors` 或 `scenes`。

先在仓库根目录运行 `npm ci` 安装锁定依赖；MIDI 解析使用 `@tonejs/midi` 2.0.28。`listAssets` 返回有序的 `scenes`（含分组、角色和造型）以及 `audio` 摘要，不列出 MIDI 和视频；这两类数据分别存于作品的 `midimusic` / `midi_order` 和 `theatre.videos`。

可在仓库根目录运行素材管理测试：

```powershell
node --test tests/project-assets.test.js
```

- `addActor {templateId, sceneId, name}`：用现有角色的属性和独立复制的造型创建新角色，脚本为空；结果含 `id`、`groupId`。它不是包含脚本及局部变量的角色复制。
- `copyActorWithScripts {templateId, sceneId, name}`：只在同一场景复制角色；支持的脚本通过反编译和编译重建，复制角色局部变量与造型并重映射 ID，返回新 `id`、`groupId` 和原/新变量 ID 映射 `variableIds`。遇到积木批注、无法反编译的积木或无法安全重映射的引用会拒绝；新脚本的积木 ID 和布局会改变，显式指向原角色的引用保留原目标。
- `addScene {templateId, name}`：用现有场景的属性和独立复制的背景创建新屏幕，角色和脚本为空；结果含 `id`。
- `copyStyle {kind, entityId, sourceKind, sourceEntityId, styleId, name?}`：复制已有造型，结果含新 `id`。
- `importImages {kind, entityId, images:[{name,dataUrl}]}`：顺序导入 1–100 张 PNG，结果含 `ids`。接受非交错 PNG，校验签名、CRC、尺寸、解压和扫描行，单张编码数据不超过 1400 万字符、尺寸不超过 8192×8192 且总像素不超过 16777216；其他格式和交错 PNG 暂不支持。
- `replaceStyleImage {kind, entityId, styleId, dataUrl}`：用经过同样校验的 PNG 替换角色造型或屏幕背景，保留造型 ID、名称、顺序及脚本引用，移除旧 CDN 地址，并将旋转中心重置、图片中心设为新尺寸的一半。共享造型会拒绝替换，需先复制；替换不会删除其他造型。
- `pruneUnreferencedStyles`：仅清理静态检查未发现引用的造型条目，返回 `ids`；无法识别运行时动态构造的引用。
- `importAudio {name, dataUrl}`：导入单个 PCM WAV 音频，返回 `id`；目前支持 8–32 位、单声道或立体声、8000–192000 Hz，须为合法 RIFF/WAVE 且音频名称不重复。
- `renameAudio {audioId, name}`、`reorderAudio {audioIds}`：重命名和排序音频；旧名称仍被引用时拒绝重命名。
- `removeAudio {audioId}`：删除音频；其他位置仍引用其 ID 或名称时拒绝。
- `importMidi {name, dataUrl}`：导入标准 MIDI 格式 0 或 1，转换为 Kitten 的 Tone MIDI 数据并返回新 ID；使用 base64 data URL，接受 `audio/midi`、`audio/mid`、`application/x-midi` 或 `application/octet-stream`。要求常规 PPQ 时间基、1–128 个完整轨道及轨道结束事件，单文件 base64 不超过 280 万字符，解析后音符不超过 50000。SMPTE 时间基、格式 2、RMID 和异常轨道不支持；名称不能与已有 MIDI 重复。转换遵循 Tone MIDI 模型，并非无损保存原文件，非模型支持的 MIDI 事件和元数据可能不保留。
- `copyMidiFromProject {sourceProject, midiId}`：复制另一作品已有 MIDI 的原生条目，保留 ID 和完整数据；目标中已有相同 ID 或名称时拒绝。
- `copyVideoFromProject {sourceProject, videoId}`：仅向视频集合为空的作品复制现有原生视频对象，保留 ID、URL 和其他元数据；不下载或复制远程资源。两个复制操作需自行确保来源作品和资源可用。
- `selectStyle {kind, entityId, styleId}`：选择该实体已有造型。
- `renameStyle {kind, entityId, styleId, name}`：重命名独占造型；共享造型需先复制。
- `reorderStyles {kind, entityId, styleIds}`、`reorderScenes {sceneIds}`、`reorderGroups {sceneId, groupIds}`：指定完整 ID 排列。
- `removeStyle {kind, entityId, styleId, nextStyleId?}`：不能删除最后一个造型；删除当前造型时须指定同实体的替代项。仍被其他数据引用时拒绝删除。
- `removeActor {entityId}`：从所属分组删除角色；其他位置仍含其 ID 或已删除分组 ID 时拒绝。角色造型条目保留，避免误删共享资源。
- `removeScene {entityId}`：只能删除空屏幕，不能删除最后一个屏幕；其他位置仍引用其 ID 时拒绝。背景造型保留。

引用检查递归检查字符串值及对象键，对于长度至少 8 的 ID 也检查字符串内嵌的 ID；短 ID 检查带引号或 XML 分隔符的嵌入形式；这是保守静态检查，无法证明运行中动态计算的名称、索引或引用不受影响。场景/角色的其他属性和变量由 `project-properties.js` 管理。

本地 Kitten4 编辑器验证：按模板生成角色和场景可见且保存后保留；角色图像序列保存保留，背景序列的选中图片在屏幕缩略图中成功解码加载，保存后序列与选择保留。PCM WAV 在声音列表及声音积木选项中显示，保存后 ID、顺序及数据保留；带脚本复制角色的脚本和局部变量可见，保存后角色及变量数据保留。标准单音 MIDI 经导入转换后在隐藏面板的列表 DOM 中出现，保存后数据及顺序完整保留；原生视频元数据复制到另一个作品后，保存的数据与输入一致。MIDI 和视频播放、复制脚本的运行效果、真实运行中的造型切换、所有图像格式和非该版本的编辑器未验证。

音频目前仅支持 PCM WAV；本地视频文件直接导入尚未支持。所检查的原生视频添加路径要求登录、上传至 CDN，并限制单个 MP4 不超过 20 MiB；微信播放还可能要求转码。视频复制保留已有资源地址，无法保证远程资源长期可用。带批注、无法反编译的积木、跨场景或无法安全重映射引用的角色复制尚未支持。
