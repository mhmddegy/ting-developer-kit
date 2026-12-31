@tool
extends Node
class_name TingApiClient

signal progress_changed(stage: String, detail: String, fraction: float)
signal log_message(message: String)
signal publish_finished(success: bool, release_id: String, error_message: String)

const CHUNK_SIZE_BYTES := 8 * 1024 * 1024
const HASH_READ_CHUNK_BYTES := 65536
const POLL_INTERVAL_SEC := 2.0
const MAX_POLL_ATTEMPTS := 1800

var _cancelled := false
var _is_running := false
var _active_request: HTTPRequest = null


const Messages = preload("res://addons/ting_publisher/ting_i18n.gd")
var locale := "en"
var _request_times: Array[int] = []
var _thread: Thread
var _gate := CancelGate.new()
var _status := 0
var _deadline_ms := 0

class CancelGate:
	var _mutex := Mutex.new()
	var _stop := false

	func stop() -> void:
		_mutex.lock()
		_stop = true
		_mutex.unlock()

	func stopped() -> bool:
		_mutex.lock()
		var result := _stop
		_mutex.unlock()
		return result


func _text(key: String) -> String:
	return Messages.label(key, locale)


func _process(_delta: float) -> void:
	if _is_running and not _cancelled and Time.get_ticks_msec() >= _deadline_ms:
		cancel()


func _exit_tree() -> void:
	cancel()
	if _thread != null and _thread.is_started():
		_thread.wait_to_finish()


func _pause(seconds: float) -> void:
	var until := Time.get_ticks_msec() + int(seconds * 1000)
	while not _cancelled and Time.get_ticks_msec() < until:
		await get_tree().process_frame


func _pace() -> void:
	while not _cancelled:
		var now := Time.get_ticks_msec()
		while not _request_times.is_empty() and now - _request_times[0] >= 61000:
			_request_times.pop_front()
		if _request_times.size() < 110:
			_request_times.push_back(now)
			return
		await _pause(0.25)


# HTTPRequest.cancel_request() need not emit request_completed.
func _result(req: HTTPRequest) -> Array:
	var result := []
	req.request_completed.connect(func(code, status, headers, body):
		result.assign([code, status, headers, body])
	, CONNECT_ONE_SHOT)
	while result.is_empty() and not _cancelled:
		await get_tree().process_frame
	return [HTTPRequest.RESULT_REQUEST_FAILED, 0, PackedStringArray(), PackedByteArray()] if _cancelled else result


func _worker(task: Callable) -> Dictionary:
	_thread = Thread.new()
	if _thread.start(task) != OK:
		return {"ok":false}
	while _thread.is_alive():
		await get_tree().process_frame
	var result = _thread.wait_to_finish()
	_thread = null
	return result if result is Dictionary and not _cancelled else {"ok":false}


static func _uuid(id: String) -> bool:
	var re := RegEx.new()
	re.compile("^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$")
	return id.length() == 36 and re.search(id) != null


static func _plain_path(path: String) -> bool:
	var cursor := path
	while cursor != cursor.get_base_dir():
		var parent := DirAccess.open(cursor.get_base_dir())
		if parent == null or parent.is_link(cursor.get_file()):
			return false
		cursor = cursor.get_base_dir()
	return true


static func _private_entry(entry: String) -> bool:
	var key := entry.to_lower()
	return key in [".env", ".git", ".hg", ".svn", ".npmrc", ".pypirc", ".netrc", ".ssh", ".aws",
		"id_rsa", "id_ed25519", "id_ecdsa", "project.godot", "export_presets.cfg", "projectsettings",
		"editorperprojectusersettings.ini", "ting_publisher.cfg", ".godot"] or key.begins_with(".env.") or key.get_extension() in ["key", "pfx", "p12", "uproject"]


static func _safe_segment(entry: String) -> bool:
	if entry.ends_with(" ") or entry.ends_with(".") or entry.to_lower() == ".ting-unpack-incomplete":
		return false
	for ch in entry:
		if ch.unicode_at(0) < 32 or ch.unicode_at(0) > 126 or '<>:"|?*\\'.contains(ch):
			return false
	var stem := entry.get_slice(".", 0).strip_edges().to_upper()
	if stem in ["CON","PRN","AUX","NUL","CONIN$","CONOUT$"]:
		return false
	return not (stem.length() == 4 and stem.left(3) in ["COM", "LPT"] and stem.right(1) in "123456789")


static func _fits(platform: String, path: String) -> bool:
	var p := path.to_lower()
	match platform:
		"windows-x64": return p.ends_with(".exe") and not p.ends_with(".console.exe")
		"linux-x64": return p.ends_with(".x86_64") or p.ends_with(".sh") or (p.get_file().get_extension() == "" and not p.contains(".app/"))
		"macos-arm64", "macos-x64": return p.get_base_dir().ends_with(".app/contents/macos")
	return false


# Identify the selected desktop architecture without executing the build.
static func _architecture(file_name: String, platform: String) -> bool:
	var file := FileAccess.open(file_name, FileAccess.READ)
	if file == null or file.get_length() < 4:
		return false
	var magic := file.get_32()
	if platform == "windows-x64" and (magic & 0xffff) == 0x5a4d and file.get_length() >= 64:
		file.seek(60)
		var offset := file.get_32()
		if offset < 64 or offset + 6 > mini(65536, file.get_length()):
			return false
		file.seek(offset)
		return file.get_32() == 0x4550 and file.get_16() == 0x8664
	if platform == "linux-x64" and (magic & 0xffff) == 0x2123:
		file.seek(2)
		var line := file.get_buffer(mini(file.get_length() - 2, 254))
		var start := 0
		while start < line.size() and line[start] in [9, 32]:
			start += 1
		var end := line.find(10)
		if end < 0 and line.size() == 254:
			return false
		if end < 0:
			end = line.size()
		for index in range(start, end):
			if line[index] in [0, 13]:
				return false
		return end > start + 1 and line[start] == 47
	if platform == "linux-x64" and magic == 0x464c457f and file.get_length() >= 20:
		if file.get_8() != 2 or file.get_8() != 1:
			return false
		file.seek(18)
		return file.get_16() == 62
	if file.get_length() < 8 or platform not in ["macos-x64","macos-arm64"]:
		return false
	var cpu := 0x01000007 if platform == "macos-x64" else 0x0100000c
	if magic == 0xfeedfacf:
		return file.get_32() == cpu
	if magic in [0xbebafeca, 0xbfbafeca]:
		file.big_endian = true
		var count := file.get_32()
		var stride := 20 if magic == 0xbebafeca else 32
		if count > 64 or 8 + count * stride > file.get_length():
			return false
		for i in count:
			file.seek(8 + i * stride)
			if file.get_32() == cpu:
				return true
	return false


func is_running() -> bool:
	return _is_running


func cancel() -> void:
	_cancelled = true
	_gate.stop()
	if _active_request != null and is_instance_valid(_active_request):
		_active_request.cancel_request()


static func validate_origin(raw_origin: String, allow_loopback_for_testing: bool) -> Dictionary:
	var trimmed := raw_origin.strip_edges()
	while trimmed.ends_with("/"):
		trimmed = trimmed.substr(0, trimmed.length() - 1)

	if trimmed.is_empty():
		return {"ok": false, "error": "API origin must not be empty."}

	var sep := trimmed.find("://")
	if sep == -1:
		return {"ok": false, "error": "API origin must include scheme (https://ting.gg)."}

	var scheme := trimmed.substr(0, sep).to_lower()
	var authority := trimmed.substr(sep + 3)
	if authority.is_empty() or authority.contains("/") or authority.contains("?") or authority.contains("#") or authority.contains("@"):
		return {"ok": false, "error": "API origin must be a base origin without path, query, fragment, or userinfo."}

	if scheme == "https" and authority == "ting.gg":
		return {"ok": true, "origin": "https://" + authority}

	if allow_loopback_for_testing and scheme == "http" and _is_loopback_authority(authority):
		return {"ok": true, "origin": "http://" + authority}

	return {"ok": false, "error": "Ting.gg Publisher v1 requires HTTPS. Refusing non-HTTPS API origin."}


static func _is_loopback_authority(authority: String) -> bool:
	var host := authority.get_slice(":", 0)
	if host not in ["localhost", "127.0.0.1"]:
		return false
	if host == authority:
		return true
	var port := authority.get_slice(":", 1)
	return authority.count(":") == 1 and str(int(port)) == port and int(port) > 0 and int(port) < 65536


static func validate_token(raw_token: String) -> Dictionary:
	var trimmed := raw_token.strip_edges()
	if trimmed.is_empty():
		return {"ok": false, "error": "Publisher token is empty. Set it in the Ting.gg Publisher dock (stored in EditorSettings)."}
	if trimmed.length() != 52 or not trimmed.begins_with("ting_pub_"):
		return {"ok": false, "error": "Publisher token must start with 'ting_pub_'."}
	for i in range(trimmed.length()):
		var code := trimmed.unicode_at(i)
		if not ((code >= 48 and code <= 57) or (code >= 65 and code <= 90) or (code >= 97 and code <= 122) or code == 45 or code == 95):
			return {"ok": false, "error": "Publisher token contains invalid characters."}
	return {"ok": true, "token": trimmed}


static func _is_valid_signed_r2_url(raw_url: String, allow_loopback: bool) -> bool:
	if raw_url.begins_with("https://"):
		return not raw_url.substr(8).get_slice("/", 0).is_empty() and not raw_url.contains("@") and not raw_url.contains("#")
	if allow_loopback and raw_url.begins_with("http://"):
		var rest := raw_url.substr(7)
		var slash := rest.find("/")
		var authority := rest.substr(0, slash) if slash != -1 else rest
		return _is_loopback_authority(authority)
	return false


static func derive_deterministic_uuid_v4(seed_text: String) -> String:
	var ctx := HashingContext.new()
	ctx.start(HashingContext.HASH_SHA256)
	ctx.update(seed_text.to_utf8_buffer())
	var digest: PackedByteArray = ctx.finish()
	digest[6] = (digest[6] & 0x0F) | 0x40
	digest[8] = (digest[8] & 0x3F) | 0x80
	var hex := digest.slice(0, 16).hex_encode().to_lower()
	return "%s-%s-%s-%s-%s" % [
		hex.substr(0, 8),
		hex.substr(8, 4),
		hex.substr(12, 4),
		hex.substr(16, 4),
		hex.substr(20, 12),
	]


static func _trim_metadata(value: String) -> String:
	var whitespace := " \n\u00a0\u1680\u2000\u2001\u2002\u2003\u2004\u2005\u2006\u2007\u2008\u2009\u200a\u2028\u2029\u202f\u205f\u3000\ufeff"
	return value.lstrip(whitespace).rstrip(whitespace)


static func normalize_release_name(raw_name: String) -> String:
	var out := ""
	for i in range(raw_name.length()):
		var code := raw_name.unicode_at(i)
		if code >= 32 and code != 127:
			out += raw_name[i]
	return _trim_metadata(out)


static func normalize_release_notes(raw_notes: String) -> String:
	var normalized := raw_notes.replace("\r\n", "\n")
	var out := ""
	for i in range(normalized.length()):
		var code := normalized.unicode_at(i)
		if code == 10 or (code >= 32 and code != 127):
			out += normalized[i]
	return _trim_metadata(out)


static func _sha256_file(full_path: String, gate: CancelGate = null) -> Dictionary:
	if not _plain_path(full_path):
		return {"ok":false}
	var file := FileAccess.open(full_path, FileAccess.READ)
	if file == null:
		return {"ok": false, "error": "Could not open file: " + full_path}
	var size := file.get_length()
	var ctx := HashingContext.new()
	ctx.start(HashingContext.HASH_SHA256)
	var remaining := size
	while remaining > 0:
		if gate != null and gate.stopped():
			return {"ok":false}
		var to_read := mini(remaining, HASH_READ_CHUNK_BYTES)
		var chunk := file.get_buffer(to_read)
		if chunk.is_empty():
			file.close()
			return {"ok": false, "error": "Unexpected EOF hashing: " + full_path}
		ctx.update(chunk)
		remaining -= chunk.size()
	file.close()
	return {"ok": true, "size": size, "sha256": ctx.finish().hex_encode().to_lower()}


static func scan_build_folder(root_dir: String, configured_exe: String, working_dir: String, gate: CancelGate = null) -> Dictionary:
	var abs_root := ProjectSettings.globalize_path(root_dir).simplify_path().trim_suffix("/")
	for component in abs_root.split("/", false):
		if _private_entry(component):
			return {"ok":false, "error":"private_files"}
	if root_dir.is_empty() or not abs_root.is_absolute_path() or abs_root == abs_root.get_base_dir() or not _plain_path(abs_root):
		return {"ok": false}
	var files: Array[Dictionary] = []
	var stack: Array[String] = [""]
	var seen := {}
	# Default delivery URL with two UUIDs. The row already includes the quotes.
	const DELIVERY_URL_BYTES := 113
	var budget := 512
	var total := 0
	while not stack.is_empty():
		var rel_dir: String = stack.pop_back()
		var full_dir := abs_root.path_join(rel_dir) if not rel_dir.is_empty() else abs_root
		var da := DirAccess.open(full_dir)
		if da == null or not _plain_path(full_dir):
			return {"ok":false}
		da.include_hidden = true
		da.include_navigational = false
		if da.list_dir_begin() != OK:
			return {"ok":false}
		while true:
			var entry := da.get_next()
			if entry.is_empty():
				break
			if gate != null and gate.stopped():
				return {"ok":false}
			var path := rel_dir.path_join(entry) if not rel_dir.is_empty() else entry
			if da.is_link(entry) or not _safe_segment(entry) or path.length() > 240 or seen.has(path.to_lower()) or seen.size() >= 10000:
				return {"ok":false}
			if _private_entry(entry):
				return {"ok":false, "error":"private_files"}
			seen[path.to_lower()] = true
			if da.current_is_dir():
				stack.push_back(path)
				continue
			var file := FileAccess.open(abs_root.path_join(path), FileAccess.READ)
			if file == null:
				return {"ok":false}
			var size := file.get_length()
			file.close()
			if size < 0 or size > 150000000000 - total:
				return {"ok":false}
			total += size
			var item := {"path":path, "size":size, "sha256":"0".repeat(64)}
			budget += JSON.stringify(item).length() + ',"url":""'.length() + DELIVERY_URL_BYTES + 1
			if 4 * ceili(budget / 3.0) + 1024 >= 4194304:
				return {"ok":false}
			files.append(item)
		da.list_dir_end()

	for item in files:
		var digest := _sha256_file(abs_root.path_join(item.path), gate)
		if not digest.ok or digest.size != item.size:
			return {"ok":false}
		item.sha256 = digest.sha256

	if files.is_empty():
		return {"ok": false, "error": "Export folder contains no files."}

	files.sort_custom(func(a: Dictionary, b: Dictionary) -> bool: return String(a["path"]) < String(b["path"]))

	var exe := _resolve_executable(files, configured_exe)
	if exe.is_empty():
		return {"ok": false, "error": "Could not detect exported executable (.exe, .x86_64, or .app/Contents/MacOS/...)."}

	var work_dir := _resolve_working_directory(files, working_dir)
	if work_dir.is_empty():
		return {"ok": false, "error": "Configured working directory does not exist in export folder."}

	var total_bytes := 0
	for item in files:
		total_bytes += int(item["size"])

	return {
		"ok": true,
		"root": abs_root,
		"executable": exe,
		"workingDirectory": work_dir,
		"totalBytes": total_bytes,
		"files": files,
	}


static func _resolve_executable(files: Array[Dictionary], configured_exe: String) -> String:
	var explicit := configured_exe.strip_edges().replace("\\", "/")
	if explicit.begins_with("/"):
		return ""

	if not explicit.is_empty():
		for f in files:
			if String(f["path"]).to_lower() == explicit.to_lower():
				return String(f["path"])
		return ""

	var fallback := ""
	for f in files:
		var p := String(f["path"])
		if _fits("windows-x64", p) or p.to_lower().ends_with(".x86_64") or _fits("macos-x64", p):
			if not fallback.is_empty():
				return ""
			fallback = p
	return fallback


static func _resolve_working_directory(files: Array[Dictionary], configured_working_dir: String) -> String:
	var wd := configured_working_dir.strip_edges().replace("\\", "/")
	if wd.begins_with("/"):
		return ""
	while wd.ends_with("/"):
		wd = wd.substr(0, wd.length() - 1)
	if wd.is_empty() or wd == ".":
		return "."
	var prefix := wd + "/"
	for f in files:
		if String(f["path"]).to_lower().begins_with(prefix.to_lower()):
			return String(f["path"]).left(wd.length())
	return ""


func publish_build(params: Dictionary) -> void:
	if _is_running:
		return
	_is_running = true
	_cancelled = false
	_gate = CancelGate.new()
	_deadline_ms = Time.get_ticks_msec() + 86400000
	_status = 0

	var origin_res := validate_origin(String(params.get("api_origin", "")), bool(params.get("allow_loopback", false)))
	if not origin_res.get("ok", false):
		_finish_error(String(origin_res.get("error", "Invalid origin")))
		return
	var origin := String(origin_res["origin"])
	var allow_loopback := bool(params.get("allow_loopback", false))

	var token_res := validate_token(String(params.get("token", "")))
	if not token_res.get("ok", false):
		_finish_error(String(token_res.get("error", "Invalid token")))
		return
	var token := String(token_res["token"])

	var game_id := String(params.get("game_id", "")).strip_edges().to_lower()
	var uuid_re := RegEx.new()
	uuid_re.compile("^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$")
	if uuid_re.search(game_id) == null:
		_finish_error("Game ID must be a valid UUID.")
		return

	var channel := String(params.get("channel", "test")).strip_edges().to_lower()
	if channel != "test" and (channel != "stable" or origin.begins_with("http://")):
		_finish_error("Channel must be 'test' or 'stable'.")
		return

	var raw_platform := String(params.get("platform", "")).strip_edges().to_lower()
	if raw_platform.begins_with("macos-"):
		_finish_error("macsoon")
		return
	if raw_platform not in ["windows-x64", "linux-x64"]:
		_finish_error("Platform must be 'windows-x64' or 'linux-x64'.")
		return

	var build_dir := String(params.get("build_dir", ""))
	progress_changed.emit(_text("scan"), raw_platform, 0.05)
	var scan := await _worker(scan_build_folder.bind(build_dir, String(params.get("executable", "")), String(params.get("working_directory", ".")), _gate))
	if not scan.get("ok", false):
		_finish_error("private_files" if scan.get("error") == "private_files" else "files")
		return
	var abs_root := String(scan["root"])
	var files: Array[Dictionary] = scan["files"]
	var exe := String(scan["executable"])
	var working_dir := String(scan["workingDirectory"])
	var platform := raw_platform
	if not _fits(platform, exe) or not _architecture(abs_root.path_join(exe), platform):
		_finish_error("files")
		return

	var release_name := normalize_release_name(String(params.get("release_name", "")))
	var release_notes := normalize_release_notes(String(params.get("release_notes", "")))

	if release_name.to_utf16_buffer().size() > 240 or release_notes.to_utf16_buffer().size() > 4000 or (release_name.is_empty() and not String(params.get("release_name", "")).is_empty()):
		_finish_error("metadata")
		return
	var seed_parts := PackedStringArray(["ting-godot-draft-v1", game_id, channel, platform, exe, working_dir, release_name, release_notes])
	for f in files:
		seed_parts.append("%s|%d|%s" % [String(f["path"]), int(f["size"]), String(f["sha256"])])
	var draft_request_id := derive_deterministic_uuid_v4("\n".join(seed_parts))

	var draft_body := {
		"game": game_id,
		"channel": channel,
		"platform": platform,
		"requestId": draft_request_id,
		"inventory": {
			"version": 1,
			"executable": exe,
			"workingDirectory": working_dir,
			"files": files,
		},
	}
	if not release_name.is_empty():
		draft_body["releaseName"] = release_name
	if not release_notes.is_empty():
		draft_body["releaseNotes"] = release_notes

	progress_changed.emit(_text("draft"), platform, 0.18)
	var draft_resp := await _api_json(origin, token, HTTPClient.METHOD_POST, "/api/v1/publisher/drafts", draft_body, true)
	if not draft_resp.get("ok", false):
		_finish_error(String(draft_resp.get("error", "Draft creation failed")))
		return

	var draft_data: Dictionary = draft_resp["data"]
	var draft_id := String(draft_data.get("id", ""))
	var draft_status := String(draft_data.get("status", ""))
	if not _uuid(draft_id) or draft_status not in ["open","sealed","published"]:
		_finish_error("Draft response missing id.")
		return
	log_message.emit(_text("draft") + " " + draft_id)


	if draft_status == "open":
		for i in range(files.size()):
			if _cancelled:
				_finish_error("Cancelled by user.")
				return
			var f: Dictionary = files[i]
			var rel_path := String(f["path"])
			var base_frac := 0.20 + 0.70 * (float(i) / float(maxi(1, files.size())))
			progress_changed.emit(_text("transfer"), "%d/%d" % [i + 1, files.size()], base_frac)

			var attach_resp := await _api_json(origin, token, HTTPClient.METHOD_POST, "/api/v1/publisher/drafts/" + draft_id, {
				"game": game_id,
				"channel": channel,
				"action": "attach",
				"path": rel_path,
			}, true)
			if not attach_resp.get("ok", false):
				_finish_error(String(attach_resp.get("error", "Attach failed")))
				return

			var attach_status := String(attach_resp["data"].get("status", ""))
			if attach_status == "attached" or attach_status == "empty":
				continue
			if attach_status != "missing":
				_finish_error("Unexpected attach status '%s' for %s" % [attach_status, rel_path])
				return

			var file_size := int(f["size"])
			var file_sha := String(f["sha256"])
			var full_file := abs_root.path_join(rel_path)

			var upload_req_id := derive_deterministic_uuid_v4("ting-godot-upload-v1\n%s\n%s\n%s\n%s" % [draft_request_id, game_id, channel, file_sha])
			var upload_res := await _stage_and_measure_upload(origin, token, allow_loopback, game_id, channel, upload_req_id, full_file, rel_path, file_size, file_sha, base_frac, 0.70 / float(maxi(1, files.size())))
			if not upload_res.get("ok", false):
				_finish_error(String(upload_res.get("error", "Upload failed")))
				return
			var upload_id := String(upload_res["id"])

			var promo_req_id := derive_deterministic_uuid_v4("ting-godot-promotion-v1\n%s\n%s\n%s\n%s" % [draft_request_id, game_id, channel, file_sha])
			var promo_res := await _promote_upload(origin, token, game_id, channel, upload_id, promo_req_id)
			if not promo_res.get("ok", false):
				_finish_error(String(promo_res.get("error", "Promotion failed")))
				return

			var post_attach := await _api_json(origin, token, HTTPClient.METHOD_POST, "/api/v1/publisher/drafts/" + draft_id, {
				"game": game_id,
				"channel": channel,
				"action": "attach",
				"path": rel_path,
			}, true)
			if not post_attach.get("ok", false) or String(post_attach["data"].get("status", "")) != "attached":
				_finish_error("Failed to attach promoted object for " + rel_path)
				return

		progress_changed.emit(_text("seal"), platform, 0.92)
		var seal_resp := await _api_json(origin, token, HTTPClient.METHOD_POST, "/api/v1/publisher/drafts/" + draft_id, {
			"game": game_id,
			"channel": channel,
			"action": "seal",
		}, true)
		if not seal_resp.get("ok", false) or String(seal_resp["data"].get("status", "")) != "sealed":
			_finish_error(String(seal_resp.get("error", "Failed to seal draft")))
			return
		log_message.emit(_text("seal"))

	progress_changed.emit(_text("upload"), channel, 0.96)
	var pub_resp := await _api_json(origin, token, HTTPClient.METHOD_POST, "/api/v1/publisher/drafts/" + draft_id, {
		"game": game_id,
		"channel": channel,
		"action": "publish",
	}, true)
	if not pub_resp.get("ok", false) or String(pub_resp["data"].get("status", "")) != "published":
		_finish_error(String(pub_resp.get("error", "Failed to publish draft")))
		return

	var release_id := String(pub_resp["data"].get("releaseId", ""))
	if not _uuid(release_id):
		_finish_error("failed")
		return
	progress_changed.emit(_text("done"), release_id, 1.0)
	log_message.emit(_text("done") + " " + release_id)
	_is_running = false
	publish_finished.emit(true, release_id, "")


func _stage_and_measure_upload(
	origin: String,
	token: String,
	allow_loopback: bool,
	game_id: String,
	channel: String,
	request_id: String,
	full_file: String,
	rel_path: String,
	file_size: int,
	file_sha: String,
	base_frac: float,
	step_span: float
) -> Dictionary:
	var create_resp := await _api_json(origin, token, HTTPClient.METHOD_POST, "/api/v1/publisher/uploads", {
		"game": game_id,
		"channel": channel,
		"requestId": request_id,
		"bytes": file_size,
		"sha256": file_sha,
	}, true)
	if not create_resp.get("ok", false):
		return create_resp
	var upload_id := String(create_resp["data"].get("id", ""))
	if not _uuid(upload_id):
		return {"ok": false, "error": "Upload creation returned no id."}

	log_message.emit(_text("transfer") + " " + upload_id)
	var status_query := "/api/v1/publisher/uploads/%s?game=%s&channel=%s" % [upload_id, game_id, channel]
	var status_resp := await _api_json(origin, token, HTTPClient.METHOD_GET, status_query, null, true)
	if not status_resp.get("ok", false):
		return status_resp
	var status_data: Dictionary = status_resp["data"]
	var state := String(status_data.get("state", ""))

	if state == "pending":
		var start_resp := await _api_json(origin, token, HTTPClient.METHOD_POST, "/api/v1/publisher/uploads/" + upload_id, {
			"game": game_id,
			"channel": channel,
			"action": "start",
		}, false)
		if not start_resp.get("ok", false):
			return start_resp
		state = String(start_resp["data"].get("status", ""))

	if state == "open":
		var part_bytes := int(status_data.get("partBytes", CHUNK_SIZE_BYTES))
		var part_count := int(status_data.get("partCount", ceili(float(file_size) / float(CHUNK_SIZE_BYTES))))
		var max_grants := int(status_data.get("maxActiveGrants", 4))

		var plan_size := maxi(CHUNK_SIZE_BYTES, ceili(file_size / 10000.0 / 1048576) * 1048576)
		if part_bytes != plan_size or part_count != ceili(float(file_size) / plan_size) or part_count < 1 or max_grants < 1:
			return {"ok":false}
		var digest := await _worker(_sha256_file.bind(full_file, _gate))
		if not digest.ok or digest.sha256 != file_sha or digest.size != file_size or not _plain_path(full_file):
			return {"ok": false}
		var fh := FileAccess.open(full_file, FileAccess.READ)
		if fh == null:
			return {"ok": false, "error": "Could not open file for upload: " + full_file}

		for part in range(1, part_count + 1):
			if _cancelled:
				fh.close()
				return {"ok": false, "error": "Cancelled by user."}

			# A grant is a reservation, never a storage receipt. Check fresh fences.
			var ready := false
			for _wait in range(MAX_POLL_ATTEMPTS):
				status_resp = await _api_json(origin, token, HTTPClient.METHOD_GET, status_query, null, true)
				if not status_resp.get("ok", false):
					return status_resp
				status_data = status_resp["data"]
				if status_data.get("state") != "open" or not (status_data.get("activeGrantFences") is Array):
					return {"ok":false}
				if not _is_part_blocked(status_data, part, int(status_data.get("maxActiveGrants", max_grants))):
					ready = true
					break
				await _pause(POLL_INTERVAL_SEC)
			if not ready:
				return {"ok":false}

			var grant_resp := await _api_json(origin, token, HTTPClient.METHOD_POST, "/api/v1/publisher/uploads/" + upload_id, {
				"game": game_id,
				"channel": channel,
				"action": "grant",
				"part": part,
			}, false)
			if not grant_resp.get("ok", false):
				fh.close()
				return grant_resp

			var grant_data: Dictionary = grant_resp["data"]
			if String(grant_data.get("status", "")) != "issued":
				fh.close()
				return {"ok": false, "error": "Part grant failed for part %d" % part}

			var signed_url := String(grant_data.get("url", ""))
			if not _is_valid_signed_r2_url(signed_url, allow_loopback):
				fh.close()
				return {"ok": false, "error": "Refusing non-HTTPS storage part URL."}

			var expected_bytes := mini(part_bytes, file_size - (part - 1) * part_bytes)
			if grant_data.get("expectedBytes") != expected_bytes or grant_data.get("partNumber") != part or fh.get_length() != file_size:
				return {"ok":false}
			fh.seek((part - 1) * part_bytes)
			var chunk := fh.get_buffer(expected_bytes)
			if chunk.size() != expected_bytes:
				fh.close()
				return {"ok": false, "error": "Short read for part %d of %s" % [part, rel_path]}

			var put_res := await _put_r2_part(signed_url, chunk)
			if not put_res.get("ok", false):
				fh.close()
				return put_res
			progress_changed.emit(_text("transfer"), "%d/%d" % [part, part_count], base_frac + step_span * (float(part) / float(part_count)) * 0.8)

		fh.close()

	var measure_requested := false
	var reconciled := false
	for _attempt in range(MAX_POLL_ATTEMPTS):
		if _cancelled:
			return {"ok": false, "error": "Cancelled by user."}
		status_resp = await _api_json(origin, token, HTTPClient.METHOD_GET, status_query, null, true)
		if not status_resp.get("ok", false):
			return status_resp
		status_data = status_resp["data"]
		state = String(status_data.get("state", ""))
		var job = status_data.get("measurementJob", null)
		if job is Dictionary and String(job.get("state", "")) == "failed":
			return {"ok": false, "error": "Upload measurement job failed for " + rel_path}
		if state == "measured":
			return {"ok": true, "id": upload_id}
		if state == "completion_unknown" and not reconciled:
			reconciled = true
			var result := await _api_json(origin, token, HTTPClient.METHOD_POST, "/api/v1/publisher/uploads/" + upload_id, {"game":game_id,"channel":channel,"action":"reconcile"}, false)
			if not result.ok:
				return result
		elif state == "open":
			if not status_data.get("activeGrantFences", []).is_empty():
				await _pause(POLL_INTERVAL_SEC)
				continue
			var comp_resp := await _api_json(origin, token, HTTPClient.METHOD_POST, "/api/v1/publisher/uploads/" + upload_id, {
				"game": game_id,
				"channel": channel,
				"action": "complete",
			}, false)
			if not comp_resp.get("ok", false):
				return comp_resp
			var comp_status := String(comp_resp["data"].get("status", ""))
			if comp_status not in ["busy", "open", "inspecting", "completing", "staged", "measured", "completion_unknown"]:
				return {"ok": false, "error": "Upload complete returned unexpected status '%s'" % comp_status}
		elif state == "staged" and not measure_requested:
			measure_requested = true
			var m_resp := await _api_json(origin, token, HTTPClient.METHOD_POST, "/api/v1/publisher/uploads/" + upload_id, {
				"game": game_id,
				"channel": channel,
				"action": "measure",
			}, false)
			if not m_resp.get("ok", false):
				return m_resp
		elif state not in ["staged", "inspecting", "completing", "measuring", "reconciling"]:
			return {"ok": false, "error": "Upload entered failure state '%s'" % state}
		await _pause(POLL_INTERVAL_SEC)

	return {"ok": false, "error": "Timed out waiting for upload measurement."}


func _promote_upload(origin: String, token: String, game_id: String, channel: String, source_id: String, request_id: String) -> Dictionary:
	var create_resp := await _api_json(origin, token, HTTPClient.METHOD_POST, "/api/v1/publisher/promotions", {
		"game": game_id,
		"channel": channel,
		"sourceId": source_id,
		"requestId": request_id,
	}, true)
	if not create_resp.get("ok", false):
		return create_resp
	var promotion_id := String(create_resp["data"].get("id", ""))
	if not _uuid(promotion_id):
		return {"ok": false, "error": "Promotion response missing id."}

	log_message.emit(_text("seal") + " " + promotion_id)
	var query_path := "/api/v1/publisher/promotions/%s?game=%s&channel=%s" % [promotion_id, game_id, channel]
	var post_path := "/api/v1/publisher/promotions/" + promotion_id
	var idle := 0
	var copied := -1
	var reconciled := false
	while idle < MAX_POLL_ATTEMPTS:
		idle += 1
		if _cancelled:
			return {"ok": false, "error": "Cancelled by user."}
		var status_resp := await _api_json(origin, token, HTTPClient.METHOD_GET, query_path, null, true)
		if not status_resp.get("ok", false):
			return status_resp
		var data: Dictionary = status_resp["data"]
		var state := String(data.get("state", ""))
		var source_state := String(data.get("sourceState", ""))
		var job = data.get("measurementJob", null)
		if job is Dictionary and String(job.get("state", "")) == "failed":
			return {"ok": false, "error": "Promotion measurement job failed."}

		if state == "completion_unknown" and not reconciled:
			reconciled = true
			var result := await _api_json(origin, token, HTTPClient.METHOD_POST, post_path, {"game":game_id,"channel":channel,"action":"reconcile"}, false)
			if not result.ok:
				return result
			continue
		if state == "pending":
			var start_res := await _api_json(origin, token, HTTPClient.METHOD_POST, post_path, {"game": game_id, "channel": channel, "action": "start"}, false)
			if not start_res.get("ok", false):
				return start_res
			continue
		if state == "copying":
			var part_count := int(data.get("partCount", 1))
			if part_count < 1 or part_count > 10000 or not (data.get("readyParts") is Array):
				return {"ok":false}
			var ready_parts: Array = data["readyParts"]
			if ready_parts.size() > part_count:
				return {"ok":false}
			var unique := {}
			for index in ready_parts:
				if typeof(index) not in [TYPE_INT, TYPE_FLOAT] or int(index) != index or index < 1 or index > part_count or unique.has(int(index)):
					return {"ok":false}
				unique[int(index)] = true
			if ready_parts.size() > copied:
				idle = 0
				copied = ready_parts.size()
			else:
				await _pause(POLL_INTERVAL_SEC)
			if ready_parts.size() < part_count:
				var next_part := 1
				for p_idx in range(1, part_count + 1):
					if not unique.has(p_idx):
						next_part = p_idx
						break
				var copy_res := await _api_json(origin, token, HTTPClient.METHOD_POST, post_path, {"game": game_id, "channel": channel, "action": "copy", "part": next_part}, false)
				if not copy_res.get("ok", false):
					return copy_res
				continue
			var comp_res := await _api_json(origin, token, HTTPClient.METHOD_POST, post_path, {"game": game_id, "channel": channel, "action": "complete"}, false)
			if not comp_res.get("ok", false):
				return comp_res
		elif state == "copied":
			if not (job is Dictionary):
				var meas_res := await _api_json(origin, token, HTTPClient.METHOD_POST, post_path, {"game": game_id, "channel": channel, "action": "measure"}, false)
				if not meas_res.get("ok", false):
					return meas_res
		elif state == "measured":
			if source_state == "cleaned":
				return {"ok": true}
			if source_state == "measured":
				var fin_res := await _api_json(origin, token, HTTPClient.METHOD_POST, post_path, {"game": game_id, "channel": channel, "action": "finalize"}, false)
				if not fin_res.get("ok", false):
					return fin_res
				continue
			if source_state != "cleaning":
				return {"ok": false, "error": "Unexpected promotion sourceState: " + source_state}
		elif state not in ["creating", "inspecting", "completing", "measuring", "reconciling"]:
			return {"ok": false, "error": "Promotion entered failure state: " + state}

		await _pause(POLL_INTERVAL_SEC)

	return {"ok": false, "error": "Timed out waiting for promotion."}


static func _is_part_blocked(status_data: Dictionary, part: int, max_grants: int) -> bool:
	var fences = status_data.get("activeGrantFences", [])
	if not (fences is Array):
		return false
	if fences.size() >= max_grants:
		return true
	for item in fences:
		if item is Dictionary and int(item.get("partNumber", -1)) == part:
			return true
	return false


func _api_json(origin: String, token: String, method: int, path_and_query: String, body_dict, retry_safe: bool) -> Dictionary:
	for attempt in range(3):
		await _pace()
		if _cancelled:
			return {"ok": false, "error": "Cancelled by user."}

		var req := HTTPRequest.new()
		req.max_redirects = 0
		req.body_size_limit = 4194304
		req.timeout = 45.0
		add_child(req)
		_active_request = req

		var headers := PackedStringArray([
			"Authorization: Bearer " + token,
			"Accept: application/json",
		])
		var payload := ""
		if body_dict != null:
			headers.append("Content-Type: application/json")
			payload = JSON.stringify(body_dict)

		var err := req.request(origin + path_and_query, headers, method, payload)
		if err != OK:
			_active_request = null
			req.queue_free()
			return {"ok": false, "error": "HTTPRequest start failed (%d)" % err}

		var completed: Array = await _result(req)
		_active_request = null
		req.queue_free()

		var result: int = completed[0]
		var code: int = completed[1]
		var resp_headers: PackedStringArray = completed[2]
		var body_bytes: PackedByteArray = completed[3]

		if code == 429 and retry_safe and attempt < 2:
			var wait_sec := _parse_retry_after(resp_headers)
			await _pause(float(wait_sec))
			continue

		var body_str := body_bytes.get_string_from_utf8()
		if result != HTTPRequest.RESULT_SUCCESS or (code != 200 and code != 202 and code != 204):
			_status = code
			return {"ok":false, "error":"HTTP"}

		if body_str.strip_edges().is_empty():
			return {"ok": true, "data": {}}

		var parsed = JSON.parse_string(body_str)
		if not (parsed is Dictionary):
			return {"ok": false, "error": "Invalid JSON response from " + path_and_query}
		return {"ok": true, "data": parsed}

	return {"ok": false, "error": "Rate limit retries exhausted."}


func _put_r2_part(signed_url: String, part_bytes: PackedByteArray) -> Dictionary:
	if _cancelled:
		return {"ok": false, "error": "Cancelled by user."}

	var req := HTTPRequest.new()
	req.max_redirects = 0
	req.body_size_limit = 65536
	req.timeout = 300.0
	add_child(req)
	_active_request = req

	# Never send Authorization header to signed storage URLs.
	var headers := PackedStringArray(["Content-Type: application/octet-stream"])
	var err := req.request_raw(signed_url, headers, HTTPClient.METHOD_PUT, part_bytes)
	if err != OK:
		_active_request = null
		req.queue_free()
		return {"ok": false, "error": "Cloud PUT start failed (%d)" % err}

	var completed: Array = await _result(req)
	_active_request = null
	req.queue_free()

	var result: int = completed[0]
	var code: int = completed[1]
	var resp_headers: PackedStringArray = completed[2]
	if result != HTTPRequest.RESULT_SUCCESS or (code != 200 and code != 204):
		return {"ok": false, "error": "Cloud PUT failed with HTTP %d" % code}

	var etag := ""
	for h in resp_headers:
		if h.to_lower().begins_with("etag:"):
			etag = h.substr(5).strip_edges()
			break
	return {"ok": true, "etag": etag}


static func _parse_retry_after(headers: PackedStringArray) -> int:
	for h in headers:
		if h.to_lower().begins_with("retry-after:"):
			var raw := h.substr(12).strip_edges()
			if raw.is_valid_int():
				return clampi(raw.to_int(), 1, 60)
	return 5


func _finish_error(msg: String) -> void:
	var key := "failed"
	if _cancelled:
		key = "cancelled"
	elif msg in ["files", "metadata", "macsoon", "private_files"]:
		key = msg
	elif msg.contains("UUID") or msg.contains("token") or msg.contains("Platform") or msg.contains("Channel") or msg.contains("origin"):
		key = "bad"
	var display := _text(key)
	if key == "private_files":
		display += " (.env.*, .git, .ssh, .npmrc, *.key, *.pfx, *.p12)"
	if key == "metadata":
		display += " 120 / 2000 UTF-16"
	if _status > 0 and not _cancelled:
		display = "HTTP %d · " % _status + display
	_is_running = false
	progress_changed.emit(display, "", 0.0)
	log_message.emit(display)
	publish_finished.emit(false, "", display)
