# AI 与二维码扩展（实验）

这些 API 编译为 Kitten4 原生积木，受目标编辑器、设备权限、作品模型数据和在线服务条件限制。编译、反编译及编辑器显示不等于服务或硬件运行成功。

以下代码是项目使用的 JavaScript 子集，交由编译器处理，不是可直接用 Node 执行的普通 JavaScript。完整工作区编译方式见 [JavaScript 子集 API](javascript-api.md)；示例中的 `model-id`、分类名等须替换为目标作品中实际存在的项目。仓库根目录的转换测试可用 `node --test tests/ai-blocks.test.js tests/javascript-source.test.js` 运行。

二维码：`scanQRCode()` 启动二维码识别，`qrCodeResult()` 读取结果，`showQRCodeResult()` 显示识别结果；`scanQRCodeLegacy()` 对应编辑器保留的旧版扫描积木。扫描和显示积木不应放入 `warp`。样本 `fixtures/qr-validation.js` 可生成 `output/qr-validation.bcm4`，已做源码往返及结构测试，已在本机编辑器确认四种积木的显示和连接；真实摄像头与扫码尚待验证。

AI 游戏：`onAIReady(() => { ... })` AI 就绪事件；`aiRunGame()`、`aiActorDie()`、`aiActorIsDead()`（布尔条件）、`aiMakeDecision()`、`aiSetFeatures(value, ...)`（1–5 个特征表达式），以及终止脚本的 `aiRecordScoreAndDelete("变量ID")`。这些 API 已做源码往返和结构测试；模型、事件及训练执行尚待适配或验证，不能将本组视为完整 AI 游戏功能。

机器学习结果读取：`mlResult()`、`mlProbability()` 映射对应原生结果积木。尚未实现完整训练流程，结果读取与实际推理也尚未验证。

需要模板已有模型：`mlTrain(modelId)`、`aiUseModelSupervised(modelId)`、`aiUseModelUnsupervised(modelId, count)`、`aiTrainAndRestart(modelId, algorithm)`、`aiInitModel(modelId, input, output, ...layers)`。模型 ID 必须来自作品的 `models`；数量 `count` 为 `"5"`、`"10"`、`"20"`、`"50"`、`"100"`，算法为 `"evolution"` 或 `"backPropagation"`；初始化允许 1–4 个隐藏层。`aiTrainAndRestart` 必须是当前语句块最后一条。编译器会启用相应的 AI 工具箱，使编辑器加载模型表。

本机编辑器已用合成元数据确认前四种模型块能显示指定模型名；合成模型不能训练，初始化块和真实模型训练均尚未运行验证。

## AI Lab 分类模型

模板作品必须包含现有 `ai_lab` 模型。按模型特征顺序传入数值表达式：

```js
let value = 0;
onStart(() => {
  value = aiLabPredict("model-id", 1, 2);
  value = aiLabConfidence("model-id", 1, 2);
  value = aiLabClassify("model-id", "分类名");
  aiLabAddData("model-id", "分类名", 1, 2);
});
```

预测与训练数据的特征参数数量须与模型定义一致，分类必须存在于模型。当前要求特征和分类名称非空且不含英文逗号，特征数量不超过 100。编译器会启用 `toolbox.ai_lab`，保留模板模型数据；它不创建或训练模型。`fixtures/ai-lab-validation.js` 和 `output/ai-lab-validation.bcm4` 是两特征合成模型测试。四类积木已在本地编辑器确认显示模型、特征、分类和连接；合成模型作品已在本地编辑器保存、重开并反编译；独立样本运行 `aiLabClassify("model1", "甲类")` 后，舞台变量显示“甲类”；真实模型训练与预测尚未验证。

机器学习张量与预测：`mlInputLists(listIdOrArray, ...)` 输入 1–4 个列表或数组表达式；`mlOutputList(listIdOrArray)` 设置输出。支持的数组表达式是 `mlMatrixSlice(matrixId, "row" | "column", index)` 和 `mlProbability()`；字符串参数表示既有全局列表 ID。`mlSetLayers(modelId, ...values)`、`mlPredict(modelId, ...values)` 接受 1–4 个数值表达式。依赖模板现有 `matrix`、`models` 或全局列表；现阶段仅通过源码往返和参数测试，模型训练、预测、列表与矩阵的实际运行行为尚未验证。

AI 游戏动作通过 `aiSetActions("无参函数名", ...)` 指定 1–5 项，通过 `aiRecordFeaturesForAction("无参函数名")` 记录；可以使用 `"auto_player_no_action"`。函数必须在同一实体中声明且不接受参数。这些积木的编辑器和训练行为仍未实测。

`procedureName("函数名")` 生成原生函数下拉表达式，函数必须在当前实体声明；该表达式的编辑器及运行行为尚未验证。

## 人脸与语音

`captureFace()` 对应拍摄或上传图片的人脸识别，不可放在 `warp` 中；`faceAge()`、`faceEmotion()`、`faceShape()` 读取结果。条件积木 `faceEmotionIs`、`faceShapeIs`、`faceGenderIs`、`faceGlassesIs` 的可选值见 [人脸条件定义](../src/shared/face-predicates.js)。本地编辑器已显示人脸识别及结果读取积木，摄像头、服务请求和识别结果尚未验证。

语音识别、提问识别和翻译接口及语言选项见 [语言 API](language-api.md)；它们依赖设备权限和服务，不保证离线可用。
