# 8086 奇偶标志性能对照

在官方编辑器打开 `output/parity-benchmark.bcm4` 并点击开始。`Phase` 为 1 时测量原逐位算法，2 为查表算法，3 表示完成。`Done` 应为 1，`BaselineSum` 和 `LookupSum` 均应为 4096。记录 `BaselineSeconds` 和 `LookupSeconds`，建议至少运行两次；也请记录卡顿或错误。

两组各计算 8192 次，输入顺序相同，每 32 次以一步执行分批。时间包含循环、输入生成、累计及批次调度开销；先执行逐位算法，可能存在预热或顺序偏差，因此不能从一次结果断言查表的纯运算成本或整个模拟器速度。计时读数为 0 时说明本次测量的计时分辨率不足，不能据此计算加速倍数。

构建：`node src/cli/work-project-cli.js build fixtures/parity-benchmark/work.json output/parity-benchmark.bcm4`。输出文件必须不存在。
