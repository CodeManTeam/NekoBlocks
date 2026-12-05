# AI、认知与摄像头逐积木审计

来源：本机 Kitten4 编辑器积木定义与生成器。以下“适配”指当前支持的 JS/DSL 范围，受选项和资源约束；“已显示”仅指导入后 AX 中观察到名称、输入和连接，不证明交互或运行；AI Lab 四块另已用合成模型保存重开。除下表特别说明外运行状态均为未实测；没有对真实人脸、二维码、训练、模型推理、权限及服务作验证。缺少动态积木、版本或编辑器实际添加项的可能性仍存在。

| 盒 | 原生积木 | API / 缺口 | 字段和输入范围 | 编辑器 | 运行 | 依赖 |
|---|---|---|---|---|---|---|
| 认知 | capture_or_upload_face_pic | captureFace | 无字段；非 warp | 已显示 | 未实测 | 摄像头或图片、识别服务 |
| 认知 | get_face_age | faceAge | 无字段 | 已显示 | 未实测 | 摄像头或图片、识别服务 |
| 认知 | get_emotion_result | faceEmotion | 无字段 | 已显示 | 未实测 | 摄像头或图片、识别服务 |
| 认知 | get_emotion | faceEmotionIs | emotion：9 项 | 已显示 | 未实测 | 摄像头或图片、识别服务 |
| 认知 | get_face_shape_result | faceShape | 无字段 | 已显示 | 未实测 | 摄像头或图片、识别服务 |
| 认知 | get_face_shape | faceShapeIs | face_shape：5 项 | 已显示 | 未实测 | 摄像头或图片、识别服务 |
| 认知 | get_gender | faceGenderIs | gender：2 项 | 已显示 | 未实测 | 摄像头或图片、识别服务 |
| 认知 | get_glasses | faceGlassesIs | glasses：3 项 | 已显示 | 未实测 | 摄像头或图片、识别服务 |
| 摄像头 | set_camera_status | cameraOn/cameraOff | status：true/false；非 warp | 已显示 | 未实测 | 摄像头权限、识别服务 |
| 摄像头 | set_camera_opcity | cameraOpacity | opcity 数值输入 | 已显示 | 未实测 | 摄像头权限、识别服务 |
| 摄像头 | get_camera_data | cameraMotion | target：stage/self/同场景角色；action_type：motion/direction | 已显示 | 未实测 | 摄像头权限、识别服务 |
| 摄像头 | turn_on_the_qrcode_camera | scanQRCodeLegacy | 无字段；非 warp | 已显示 | 未实测 | 摄像头权限、识别服务 |
| 摄像头 | turn_on_the_camera | scanQRCode | scan_type：qr_code；非 warp | 已显示 | 未实测 | 摄像头权限、识别服务 |
| 摄像头 | display_recognition_result | showQRCodeResult | 无字段；非 warp | 已显示 | 未实测 | 摄像头权限、识别服务 |
| 摄像头 | get_recognition_result | qrCodeResult | 无字段 | 已显示 | 未实测 | 摄像头权限、识别服务 |
| GameAI | auto_player_on_ai_ready | onAIReady | DO 语句输入 | 已显示并保存反编译 | 未实测 | 模型、函数、变量及运行时 |
| GameAI | auto_player_set_action | aiSetActions | items 1–5，ACTION 字段引用无参函数 | 已显示并保存反编译（2 项） | 未实测 | 模型、函数、变量及运行时 |
| GameAI | auto_player_actor_die | aiActorDie | 无字段 | 已显示 | 未实测 | 模型、函数、变量及运行时 |
| GameAI | auto_player_actor_is_dead | aiActorIsDead | 无字段 | 已显示 | 未实测 | 模型、函数、变量及运行时 |
| GameAI | auto_player_set_feature | aiSetFeatures | items 1–5，FEATURE 输入 | 已显示（2 项） | 未实测 | 模型、函数、变量及运行时 |
| GameAI | auto_player_make_decision | aiMakeDecision | 无字段 | 已显示 | 未实测 | 模型、函数、变量及运行时 |
| GameAI | auto_player_record_score_and_delete_actor | aiRecordScoreAndDelete | val_name 变量 ID；终止语句 | 已显示 | 未实测 | 模型、函数、变量及运行时 |
| GameAI | auto_player_init_new_model | aiInitModel | model_name，input/output，LAYER 1–4 | 已显示并保存反编译（2 项） | 未实测 | 模型、函数、变量及运行时 |
| GameAI | auto_player_use_model_unsupervised | aiUseModelUnsupervised | model_name，actor_num 5/10/20/50/100 | 已显示（合成模型） | 未实测 | 模型、函数、变量及运行时 |
| GameAI | auto_player_use_model_supervised | aiUseModelSupervised | model_name | 已显示（合成模型） | 未实测 | 模型、函数、变量及运行时 |
| GameAI | auto_player_record_features_for_action | aiRecordFeaturesForAction | procedure_name 引用无参函数 | 已显示并保存反编译 | 未实测 | 模型、函数、变量及运行时 |
| GameAI | auto_player_run_game_ai | aiRunGame | 无字段 | 已显示 | 未实测 | 模型、函数、变量及运行时 |
| GameAI | auto_player_train_save_restart | aiTrainAndRestart | model_name，algorithm_name 两项；终止语句 | 已显示（合成模型） | 未实测 | 模型、函数、变量及运行时 |
| GameAI | procedures_dropdown | procedureName | procedure_name：现有实体函数 | 未验证 | 未实测 | 模型、函数、变量及运行时 |
| 机器学习 | get_excel | mlMatrixSlice | file、direction、index | 未验证 | 未实测 | 模型、矩阵、列表、训练运行时 |
| 机器学习 | set_input_tensor | mlInputLists | items 1–4，LIST 输入 | 已显示（2 项） | 未实测 | 模型、矩阵、列表、训练运行时 |
| 机器学习 | set_output_tensor | mlOutputList | output 输入 | 已显示（列表） | 未实测 | 模型、矩阵、列表、训练运行时 |
| 机器学习 | set_layer | mlSetLayers | name，items 1–4、value 1–5，NUMBER 输入 | 已显示并保存反编译（2 项） | 未实测 | 模型、矩阵、列表、训练运行时 |
| 机器学习 | ml_train | mlTrain | name 模型 ID | 已显示（合成模型） | 未实测 | 模型、矩阵、列表、训练运行时 |
| 机器学习 | ml_predict | mlPredict | name，items 1–4，NUMBER 输入 | 已显示并保存反编译（2 项） | 未实测 | 模型、矩阵、列表、训练运行时 |
| 机器学习 | ml_result | mlResult | 无字段 | 已显示并保存反编译 | 未实测 | 模型、矩阵、列表、训练运行时 |
| 机器学习 | ml_probability | mlProbability | 无字段 | 已显示并保存反编译 | 未实测 | 模型、矩阵、列表、训练运行时 |
| AI Lab | ai_lab_predict_classification | aiLabPredict | model_name、id_、feature_name；LAYER | 已显示（合成模型） | 未实测 | 作品 ai_lab 模型、数据及训练服务 |
| AI Lab | ai_lab_predict_confidence | aiLabConfidence | model_name、id_、feature_name；LAYER | 已显示（合成模型） | 未实测 | 作品 ai_lab 模型、数据及训练服务 |
| AI Lab | ai_lab_classify | aiLabClassify | model_name、id_、class_name；CLASS | 已显示并保存重开（合成模型） | 一次运行返回甲类 | 作品 ai_lab 模型、数据及训练服务 |
| AI Lab | ai_lab_add_data | aiLabAddData | model_name、id_、class_name、feature_name；CLASS、LAYER | 已显示（合成模型） | 未实测 | 作品 ai_lab 模型、数据及训练服务 |
