import path from "node:path";

export function toRepoRoot(targetPath, root) {
	if (!targetPath || !root) {
		return null;
	}

	const rootPath = path.resolve(root);
	const resolved = path.resolve(targetPath);
	if (resolved === rootPath) {
		return null;
	}

	const prefix = `${rootPath}${path.sep}`;
	if (!(resolved === rootPath || resolved.startsWith(prefix))) {
		return null;
	}

	const rel = path.relative(rootPath, resolved).split(path.sep).filter(Boolean);
	if (rel.length < 1) {
		return null;
	}

	return path.join(rootPath, rel[0]);
}
