# AI 积木研究记录（2026-12-05）

资料：本机 `CodemaoSaver/mirror/kitten4/kitten/build/kitten.cd3a212bde64d5d4bfa9.js` 的 Blockly 定义、mutation 和生成器。识别出多组互不相同的 AI 功能：

- 人脸认知：拍照/上传、结果读取及判断；已有支持。
- 摄像头及二维码：二维码四个块已编译/反编译，并在编辑器中确认显示；需设备、扫码与权限验证。
- AI 游戏（`auto_player_*`）：基本动作、特征输入、状态和记录分数部分已适配。AI 就绪事件帽已适配；指定行为、模型、训练块仍需适配。模型类引用 `project.models`，行为类引用函数；终止型块没有 next 连接。
- 机器学习：`ml_result`、`ml_probability` 已做静态适配。`get_excel` 引用 matrix，`set_input_tensor` 引用列表，`set_layer`、`ml_train`、`ml_predict` 引用模型；另有动态 mutation。需真实模板验证并覆盖资源元数据。
- AI Lab（`ai_lab_*`）：模型表位于 `project.ai_lab`。编辑器的模型状态使用 `model_state.id`、`model_name`、`features`、`classifications`；预测和训练数据积木的 `mutation` 包含模型 ID、模型名、逗号分隔特征名，动态输入叫 `LAYER0` 等。分类积木还包含分类列表及 `CLASS` 字段。四块已用合成模型验证编译/反编译及本地编辑器显示；真实模型训练状态、保存重开和服务行为尚未验证。

自动测试只验证源码与原生结构的转换，绝不证明设备、账号、网络、识别、训练或模型推理可用。请使用有权使用的模型和设备。
