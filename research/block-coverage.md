# Kitten4 积木适配盘点

本机编辑器 bundle 的静态扫描识别 314 个直接声明的候选类型，其中 68 个名称在编译器源码出现。此数字不是支持率：扫描会漏掉动态定义，名称出现也不代表全部模式、JavaScript API 或运行行为受支持。详见 `block-inventory.json`，可使用 `node tools/block-inventory.js <本地编辑器 bundle>` 重新生成。

2026-12-05：`capture_or_upload_face_pic`、`get_face_age`、`get_emotion_result`、`get_face_shape_result` 已编译、反编译并在编辑器中显示，真实识别尚未验证。AI 实验室模型（`ai_lab_*`）有模型 ID、名称、特征、分类等 mutation 和项目数据依赖，需要单独研究；摄像头、联网和模型服务不能由积木序列化本身证明。其余积木尚未全面适配或逐个验证。

2026-12-05 后续：人脸情绪、脸型、性别、眼镜四种判断已接入，编辑器确认积木显示和连接；识别服务未实测。

同日新增摄像头状态、透明度和动作数据积木，编辑器确认显示和连接；摄像头设备及权限流程尚未实测。
