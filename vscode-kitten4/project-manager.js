'use strict';
const path = require('node:path');

function loadTool(vscode, moduleName) {
  const configured = vscode.workspace
    .getConfiguration('kitten4')
    .get('toolkitPath');
  const roots = [
    configured,
    ...(vscode.workspace.workspaceFolders || []).map((f) => f.uri.fsPath),
    path.resolve(__dirname, '..'),
  ].filter(Boolean);
  for (const root of roots) {
    const groups = {
      'javascript-source': 'compiler',
      'source-compiler': 'compiler',
      'oop-lowering': 'compiler',
      'work-project': 'project',
      'import-project': 'project',
      'build-output': 'project',
      'project-assets': 'project',
      'project-properties': 'project',
      'runtime-transparency': 'project',
      'cdn-publish-file': 'publish',
    };
    const target = path.join(
      root,
      'src',
      groups[moduleName] || 'project',
      moduleName + '.js',
    );
    if (require('node:fs').existsSync(target)) return require(target);
  }
  throw new Error(
    '找不到 Code to Kitten 工具目录。请打开项目工作区，或在 kitten4.toolkitPath 中设置工具目录。',
  );
}
async function manageProject(vscode, provider) {
  const doc = provider.active;
  if (!doc?.ready) throw new Error('请先打开并加载 Kitten4 作品');
  const assets = loadTool(vscode, 'project-assets'),
    properties = loadTool(vscode, 'project-properties');
  const original = await doc.snapshot(),
    project = JSON.parse(original),
    summary = assets.listAssets(project);
  const choice = async (items, placeholder) =>
    vscode.window.showQuickPick(items, {
      placeHolder: placeholder,
      matchOnDescription: true,
    });
  const scenes = summary.scenes.map((scene) => ({
    label: scene.screenName || scene.name || '未命名屏幕',
    description: scene.id,
    scene,
  }));
  const selected = await choice(
    [
      ...scenes,
      { label: '$(add) 新建屏幕', action: 'addScene' },
      { label: '$(list-ordered) 调整屏幕顺序', action: 'reorderScenes' },
      { label: '$(unmute) 管理声音', action: 'audio' },
      {
        label: '$(music) 导入 MIDI 文件',
        description: '支持标准格式 0/1',
        action: 'importMidi',
      },
      {
        label: '$(files) 从其他作品复制 MIDI 或视频',
        description: '视频保留原 CDN 地址，需要网络和资源可用',
        action: 'copyMedia',
      },
      { label: '$(symbol-variable) 管理变量和列表初始值', action: 'variables' },
      { label: '$(screen-full) 修改画布尺寸', action: 'size' },
    ],
    '选择作品管理操作',
  );
  if (!selected) return;
  let operation;
  if (selected.action === 'importMidi') {
    const files = await vscode.window.showOpenDialog({
      canSelectMany: false,
      filters: { 'MIDI 文件': ['mid', 'midi'] },
      openLabel: '导入 MIDI',
    });
    if (!files?.length) return;
    const file = files[0],
      bytes = await vscode.workspace.fs.readFile(file);
    const op = {
      type: 'importMidi',
      name: path.basename(file.fsPath, path.extname(file.fsPath)),
      dataUrl: `data:audio/midi;base64,${Buffer.from(bytes).toString('base64')}`,
    };
    const result = assets.applyAssetOperations(project, [op]);
    await provider.replaceSnapshot(doc, result.project, original);
    return;
  }
  if (selected.action === 'copyMedia') {
    const kind = await choice(
      [
        { label: '复制已有作品的 MIDI', id: 'midi' },
        { label: '复制已有作品的视频（保留原 CDN 地址）', id: 'video' },
      ],
      '选择素材类型',
    );
    if (!kind) return;
    const files = await vscode.window.showOpenDialog({
      canSelectMany: false,
      filters: { 'Kitten4 作品': ['bcm4', 'bcm'] },
      openLabel: '选择来源作品',
    });
    if (!files?.length) return;
    let sourceProject;
    try {
      sourceProject = JSON.parse(
        Buffer.from(await vscode.workspace.fs.readFile(files[0]))
          .toString('utf8')
          .replace(/^\uFEFF/, ''),
      );
    } catch {
      throw new Error('无法读取来源作品，请选择有效的 Kitten4 作品');
    }
    const rows =
      kind.id === 'midi'
        ? (sourceProject.midimusic || [])
            .filter((v) => Array.isArray(v) && v.length === 2)
            .map(([id, v]) => ({ label: v?.name || id, description: id, id }))
        : Object.entries(sourceProject.theatre?.videos || {}).map(
            ([id, v]) => ({
              label: v?.name || id,
              description: `${id} · 使用原视频地址`,
              id,
            }),
          );
    if (!rows.length) throw new Error('来源作品没有可复制的对应素材');
    const media = await choice(rows, '选择已有素材');
    if (!media) return;
    const op =
      kind.id === 'midi'
        ? { type: 'copyMidiFromProject', sourceProject, midiId: media.id }
        : { type: 'copyVideoFromProject', sourceProject, videoId: media.id };
    const result = assets.applyAssetOperations(project, [op]);
    await provider.replaceSnapshot(doc, result.project, original);
    return;
  }
  if (selected.action === 'audio') {
    const action = await choice(
      [
        { label: '导入 PCM WAV 声音', id: 'importAudio' },
        { label: '重命名声音', id: 'renameAudio' },
        { label: '调整声音顺序', id: 'reorderAudio' },
        { label: '删除声音', id: 'removeAudio' },
      ],
      '选择声音操作',
    );
    if (!action) return;
    if (action.id === 'importAudio') {
      const files = await vscode.window.showOpenDialog({
        canSelectMany: false,
        filters: { 'WAV 音频': ['wav'] },
        openLabel: '导入声音',
      });
      if (!files?.length) return;
      const file = files[0],
        bytes = await vscode.workspace.fs.readFile(file);
      operation = {
        type: 'importAudio',
        name: path.basename(file.fsPath, path.extname(file.fsPath)),
        dataUrl: `data:audio/wav;base64,${Buffer.from(bytes).toString('base64')}`,
      };
    } else {
      const rows = (summary.audio || []).map((a) => ({
        label: a.name || a.id,
        description: a.id,
        audioId: a.id,
      }));
      const audio = await choice(rows, '选择声音');
      if (!audio) return;
      if (action.id === 'removeAudio')
        operation = { type: 'removeAudio', audioId: audio.audioId };
      if (action.id === 'renameAudio') {
        const name = await vscode.window.showInputBox({
          prompt: '声音名称',
          value: audio.label,
        });
        if (name === undefined) return;
        operation = { type: 'renameAudio', audioId: audio.audioId, name };
      }
      if (action.id === 'reorderAudio') {
        const direction = await choice(
          [
            { label: '上移', value: -1 },
            { label: '下移', value: 1 },
          ],
          '选择移动方向',
        );
        if (!direction) return;
        const ids = rows.map((a) => a.audioId),
          index = ids.indexOf(audio.audioId),
          next = index + direction.value;
        if (next < 0 || next >= ids.length) throw new Error('声音已在边界');
        [ids[index], ids[next]] = [ids[next], ids[index]];
        operation = { type: 'reorderAudio', audioIds: ids };
      }
    }
    const result = assets.applyAssetOperations(project, [operation]);
    await provider.replaceSnapshot(doc, result.project, original);
    return;
  }
  if (selected.action === 'size') {
    const field = (
      await choice([{ label: 'width' }, { label: 'height' }], '选择画布尺寸')
    )?.label;
    if (!field) return;
    const raw = await vscode.window.showInputBox({
      prompt: `设置 ${field}（像素）`,
      value: String(project.size?.[field] ?? ''),
    });
    if (raw === undefined) return;
    const value = Number(raw);
    if (!raw.trim() || !Number.isFinite(value))
      throw new Error('请输入有效数字');
    await provider.replaceSnapshot(
      doc,
      properties.applyProperties(project, {
        version: 1,
        size: { [field]: value },
      }),
      original,
    );
    return;
  }
  if (selected.action === 'reorderScenes') {
    const target = await choice(scenes, '选择屏幕');
    if (!target) return;
    const direction = await choice(
      [
        { label: '上移', value: -1 },
        { label: '下移', value: 1 },
      ],
      '选择移动方向',
    );
    if (!direction) return;
    const ids = scenes.map((s) => s.scene.id),
      index = ids.indexOf(target.scene.id),
      next = index + direction.value;
    if (next < 0 || next >= ids.length) throw new Error('屏幕已在边界');
    [ids[index], ids[next]] = [ids[next], ids[index]];
    const result = assets.applyAssetOperations(project, [
      { type: 'reorderScenes', sceneIds: ids },
    ]);
    await provider.replaceSnapshot(doc, result.project, original);
    return;
  }
  if (selected.action === 'variables') {
    const rows = properties.exportProperties(project).variables.map((v) => ({
      label: project.variables[v.id]?.name || v.id,
      description: v.id,
      variable: v,
    }));
    const selectedVar = await choice(rows, '选择已有变量或列表');
    if (!selectedVar) return;
    const field = (
      await choice(
        ['value', 'visible', 'theme', 'scale', 'position', 'offset'].map(
          (label) => ({ label }),
        ),
        '选择要修改的属性',
      )
    )?.label;
    if (!field) return;
    const old = selectedVar.variable[field],
      raw = await vscode.window.showInputBox({
        prompt: `输入 ${field} 的 JSON 值`,
        value: JSON.stringify(old ?? null),
      });
    if (raw === undefined) return;
    let value;
    try {
      value = JSON.parse(raw);
    } catch {
      throw new Error('请输入有效 JSON，例如数字、字符串、布尔值或数组');
    }
    await provider.replaceSnapshot(
      doc,
      properties.applyProperties(project, {
        version: 1,
        variables: [{ id: selectedVar.variable.id, [field]: value }],
      }),
      original,
    );
    return;
  }
  if (selected.action === 'addScene') {
    const template = await choice(
      scenes,
      '选择屏幕模板（复制背景与属性，脚本清空）',
    );
    if (!template) return;
    const name = await vscode.window.showInputBox({
      prompt: '新屏幕名称',
      value: `${template.label} 副本`,
    });
    if (name === undefined) return;
    operation = { type: 'addScene', templateId: template.scene.id, name };
  } else {
    const scene = selected.scene;
    const entityChoices = [
      {
        label: '$(device-desktop) 屏幕属性和背景',
        entity: {
          kind: 'scenes',
          id: scene.id,
          name: scene.screenName || scene.name,
          styles: scene.styles,
          currentStyleId: scene.currentStyleId,
        },
      },
      ...scene.actors.map((a) => ({
        label: `$(person) ${a.name || '未命名角色'}`,
        description: a.id,
        entity: { ...a, kind: 'actors' },
      })),
      { label: '$(add) 新建角色', action: 'addActor' },
      {
        label: '$(copy) 复制角色及受支持的脚本',
        action: 'copyActorWithScripts',
      },
      { label: '$(trash) 删除屏幕', action: 'removeScene' },
    ];
    const entity = await choice(entityChoices, '选择要管理的屏幕或角色');
    if (!entity) return;
    if (entity.action === 'removeScene')
      operation = { type: 'removeScene', entityId: scene.id };
    else if (
      entity.action === 'addActor' ||
      entity.action === 'copyActorWithScripts'
    ) {
      const withScripts = entity.action === 'copyActorWithScripts';
      const templates = (withScripts ? [scene] : summary.scenes).flatMap((s) =>
        s.actors.map((a) => ({
          label: a.name || '未命名角色',
          description: `${s.screenName || s.name} · ${a.id}`,
          actor: a,
        })),
      );
      if (!templates.length) throw new Error('作品中没有可用的角色模板');
      const template = await choice(
        templates,
        withScripts
          ? '选择本屏幕角色（含不支持的积木、批注或引用时会拒绝）'
          : '选择角色模板（复制造型与属性，脚本清空）',
      );
      if (!template) return;
      const name = await vscode.window.showInputBox({
        prompt: '新角色名称',
        value: `${template.label} 副本`,
      });
      if (name === undefined) return;
      operation = {
        type: withScripts ? 'copyActorWithScripts' : 'addActor',
        templateId: template.actor.id,
        sceneId: scene.id,
        name,
      };
    } else {
      const target = entity.entity,
        actions = [
          { label: '修改名称', id: 'name' },
          { label: '编辑初始属性', id: 'properties' },
          {
            label: '设置或删除运行时初始化透明度',
            description: '独立启动脚本；与其他启动脚本的先后顺序不保证',
            id: 'runtimeTransparency',
          },
          { label: '选择当前造型', id: 'selectStyle' },
          { label: '重命名造型', id: 'renameStyle' },
          { label: '复制造型', id: 'copyStyle' },
          {
            label: '替换造型图片',
            description: '保留造型 ID 和名称；不支持共享造型',
            id: 'replaceStyleImage',
          },
          { label: '导入 PNG 造型', id: 'importImages' },
          { label: '移动造型顺序', id: 'reorderStyles' },
          { label: '删除造型', id: 'removeStyle' },
        ];
      if (target.kind === 'actors')
        actions.push({ label: '删除角色', id: 'removeActor' });
      else actions.push({ label: '调整角色组顺序', id: 'reorderGroups' });
      const action = await choice(actions, '选择操作');
      if (!action) return;
      if (action.id === 'runtimeTransparency') {
        const api = loadTool(vscode, 'runtime-transparency');
        const current = api.inspectRuntimeTransparency(
          project,
          target.kind,
          target.id,
        );
        const input = await vscode.window.showInputBox({
          prompt:
            '运行时初始化透明度 0–100；留空删除生成的启动脚本。顺序不保证，后续脚本可修改；不改变编辑态外观。',
          value: current === null ? '' : String(current),
        });
        if (input === undefined) return;
        const value = input.trim() === '' ? null : Number(input);
        if (
          value !== null &&
          (!Number.isInteger(value) || value < 0 || value > 100)
        )
          throw new Error('透明度必须是 0–100 的整数');
        await provider.replaceSnapshot(
          doc,
          api.setRuntimeTransparency(project, target.kind, target.id, value),
          original,
        );
        return;
      }
      const styles = (target.styles || []).map((s) => ({
        label: s.name || s.id || String(s),
        description: s.id || String(s),
        styleId: s.id || s,
      }));
      if (action.id === 'name' || action.id === 'properties') {
        const fields =
          action.id === 'name'
            ? ['name']
            : target.kind === 'actors'
              ? [
                  'x',
                  'y',
                  'scale',
                  'rotation',
                  'rotation_type',
                  'visible',
                  'draggable',
                  'lock',
                ]
              : ['screen_name'];
        const field =
          action.id === 'name'
            ? target.kind === 'scenes'
              ? 'screen_name'
              : 'name'
            : (
                await choice(
                  fields.map((f) => ({ label: f })),
                  '选择初始属性',
                )
              )?.label;
        if (!field) return;
        const source = project.theatre[target.kind][target.id],
          current = source[field];
        const raw = await vscode.window.showInputBox({
          prompt: `设置 ${field}${field === 'rotation' ? '（弧度）' : ''}`,
          value: current === undefined ? '' : String(current),
        });
        if (raw === undefined) return;
        let value = raw;
        if (['x', 'y', 'scale', 'rotation', 'rotation_type'].includes(field)) {
          value = Number(raw);
          if (!raw.trim() || !Number.isFinite(value))
            throw new Error('请输入有效数字');
        }
        if (['visible', 'draggable', 'lock'].includes(field)) {
          if (!['true', 'false'].includes(raw))
            throw new Error('请输入 true 或 false');
          value = raw === 'true';
        }
        const result = properties.applyProperties(project, {
          version: 1,
          entities: [{ kind: target.kind, id: target.id, [field]: value }],
        });
        await provider.replaceSnapshot(doc, result.project || result, original);
        return;
      }
      if (action.id === 'removeActor')
        operation = { type: 'removeActor', entityId: target.id };
      else if (action.id === 'reorderGroups') {
        const ids = [...(project.theatre.scenes[target.id].group_order || [])];
        const groups = ids.map((id) => {
          const group = project.theatre.groups[id];
          return {
            label:
              group.name ||
              group.actors
                .map(
                  (actorId) => project.theatre.actors[actorId]?.name || actorId,
                )
                .join('、') ||
              '空组',
            description: id,
            id,
          };
        });
        const group = await choice(groups, '选择角色组');
        if (!group) return;
        const direction = await choice(
          [
            { label: '上移', value: -1 },
            { label: '下移', value: 1 },
          ],
          '选择移动方向',
        );
        if (!direction) return;
        const index = ids.indexOf(group.id),
          next = index + direction.value;
        if (next < 0 || next >= ids.length) throw new Error('角色组已在边界');
        [ids[index], ids[next]] = [ids[next], ids[index]];
        operation = {
          type: 'reorderGroups',
          sceneId: target.id,
          groupIds: ids,
        };
      } else if (action.id === 'importImages') {
        const files = await vscode.window.showOpenDialog({
          canSelectMany: true,
          filters: { 'PNG 图片': ['png'] },
          openLabel: '导入造型',
        });
        if (!files?.length) return;
        if (files.length > 100) throw new Error('一次最多导入 100 张图片');
        const images = [];
        for (const file of files) {
          const bytes = await vscode.workspace.fs.readFile(file);
          images.push({
            name: path.basename(file.fsPath, path.extname(file.fsPath)),
            dataUrl: `data:image/png;base64,${Buffer.from(bytes).toString('base64')}`,
          });
        }
        operation = {
          type: 'importImages',
          kind: target.kind,
          entityId: target.id,
          images,
        };
      } else {
        const style = await choice(styles, '选择造型');
        if (!style) return;
        const base = {
          kind: target.kind,
          entityId: target.id,
          styleId: style.styleId,
        };
        if (action.id === 'selectStyle')
          operation = { type: 'selectStyle', ...base };
        if (action.id === 'renameStyle') {
          const name = await vscode.window.showInputBox({
            prompt: '造型名称',
            value: style.label,
          });
          if (name === undefined) return;
          operation = { type: 'renameStyle', ...base, name };
        }
        if (action.id === 'replaceStyleImage') {
          const files = await vscode.window.showOpenDialog({
            canSelectMany: false,
            filters: { 'PNG 图片': ['png'] },
            openLabel: '替换造型图片',
          });
          if (!files?.length) return;
          const bytes = await vscode.workspace.fs.readFile(files[0]);
          operation = {
            type: 'replaceStyleImage',
            ...base,
            dataUrl: `data:image/png;base64,${Buffer.from(bytes).toString('base64')}`,
          };
        }
        if (action.id === 'copyStyle')
          operation = {
            type: 'copyStyle',
            ...base,
            sourceKind: target.kind,
            sourceEntityId: target.id,
          };
        if (action.id === 'removeStyle') {
          const other = styles.filter((s) => s.styleId !== style.styleId);
          const replacement =
            style.styleId === target.currentStyleId
              ? await choice(other, '选择删除后使用的造型')
              : undefined;
          if (style.styleId === target.currentStyleId && !replacement) return;
          operation = {
            type: 'removeStyle',
            ...base,
            ...(replacement ? { nextStyleId: replacement.styleId } : {}),
          };
        }
        if (action.id === 'reorderStyles') {
          const direction = await choice(
            [
              { label: '上移', value: -1 },
              { label: '下移', value: 1 },
            ],
            '选择移动方向',
          );
          if (!direction) return;
          const ids = styles.map((s) => s.styleId),
            index = ids.indexOf(style.styleId),
            next = index + direction.value;
          if (next < 0 || next >= ids.length) throw new Error('造型已在边界');
          [ids[index], ids[next]] = [ids[next], ids[index]];
          operation = {
            type: 'reorderStyles',
            kind: target.kind,
            entityId: target.id,
            styleIds: ids,
          };
        }
      }
    }
  }
  if (operation) {
    const result = assets.applyAssetOperations(project, [operation]);
    await provider.replaceSnapshot(doc, result.project, original);
  }
}
module.exports = { manageProject, loadTool };
