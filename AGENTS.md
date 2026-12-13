# 使用合成数据演示小镇

在项目根目录运行 `npm ci` 安装依赖。

演示使用本地的 `data/synthetic/<town>/`。每座小镇都需要 `mapping.json` 和至少一个 `summaries/<id>/summary.json`。这些数据不随仓库分发，启动命令也不会自动生成。若提示 `Missing local demo datasets`，请补齐列出的目录，或单独启动已有数据的小镇。

## 演示全部小镇

```sh
npm run demo:towns
```

命令会在浏览器中为 7 座小镇各打开一个标签页，并在终端打印访问地址。

## 只演示一座小镇

以 Portofino 为例：

```sh
VIS_DATA=synthetic/portofino npm run dev
```

在终端打印的本地地址后加上 `?town=portofino`，例如 `http://localhost:5173/?town=portofino`。以终端实际显示的端口为准。

切换小镇时，同时替换 `VIS_DATA` 和 `?town=` 中的名称。可选名称：`portofino`、`gion`、`hallstatt`、`vernazza`、`colmar`、`bibury`、`annecy`。

在运行命令的终端按 `Ctrl+C` 停止演示。
