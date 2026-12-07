/**
 * 将扁平列表构建为树状结构
 * @param list 扁平数据列表
 * @param idKey 主键字段名 (默认 'id')
 * @param parentKey 父级字段名 (默认 'pid')
 * @param childrenKey 子节点字段名 (默认 'children')
 */
export function buildTree<T extends Record<string, any>>(
  list: T[],
  idKey: string = 'id',
  parentKey: string = 'pid',
  childrenKey: string = 'children',
): (T & Record<string, any>)[] {
  const map = new Map<any, any>();
  const roots: any[] = [];

  // 第一遍: 建立 id → node 映射
  for (const item of list) {
    const node: any = item?.toJSON ? item.toJSON() : { ...item };
    node[childrenKey] = [];
    map.set(node[idKey], node);
  }

  // 第二遍: 把子节点挂到父节点下
  for (const node of map.values()) {
    const pid = node[parentKey];
    if (pid && map.has(pid)) {
      map.get(pid)[childrenKey].push(node);
    } else {
      roots.push(node);
    }
  }

  return roots;
}
