@tool
extends EditorPlugin

const TingDockScript := preload("res://addons/ting_publisher/ting_dock.gd")

var _dock: TingPublisherDock
var _export_plugin: TingExportHookPlugin


class TingExportHookPlugin extends EditorExportPlugin:
	var owner_plugin: EditorPlugin
	var _last_export_path := ""
	var _last_features := PackedStringArray()
	var _last_is_debug := false
	var _last_flags := 0
	var _dedicated := false

	func _get_name() -> String:
		return "TingPublisherExportHook"

	# Godot 4 passes (features, is_debug, path, flags) to _export_begin and invokes _export_end() when finished.
	func _export_begin(features: PackedStringArray, is_debug: bool, path: String, flags: int) -> void:
		_last_features = features
		_last_is_debug = is_debug
		_last_export_path = path
		_last_flags = flags
		# The end hook supplies no success flag. Never pick up an older export.
		var parent := ProjectSettings.globalize_path(path).get_base_dir()
		var dir := DirAccess.open(parent)
		_dedicated = false
		if dir != null:
			dir.include_hidden = true
			_dedicated = dir.get_files().is_empty() and dir.get_directories().is_empty()

	func _export_end() -> void:
		if _dedicated and owner_plugin != null and owner_plugin.has_method("_handle_export_end"):
			owner_plugin.call_deferred("_handle_export_end", _last_features, _last_is_debug, _last_export_path, _last_flags)


func _enter_tree() -> void:
	_dock = TingDockScript.new()
	add_control_to_dock(DOCK_SLOT_RIGHT_UL, _dock)

	_export_plugin = TingExportHookPlugin.new()
	_export_plugin.owner_plugin = self
	add_export_plugin(_export_plugin)


func _exit_tree() -> void:
	if _export_plugin != null:
		remove_export_plugin(_export_plugin)
		_export_plugin = null

	if _dock != null:
		remove_control_from_docks(_dock)
		_dock.queue_free()
		_dock = null


func _handle_export_end(features: PackedStringArray, is_debug: bool, path: String, _flags: int) -> void:
	if _dock == null or path.strip_edges().is_empty():
		return

	if is_debug:
		return
	var platform := ""
	if "windows" in features and "x86_64" in features:
		platform = "windows-x64"
	elif "linux" in features and "x86_64" in features:
		platform = "linux-x64"
	elif "macos" in features and ("arm64" in features) != ("x86_64" in features):
		platform = "macos-arm64" if "arm64" in features else "macos-x64"
	if platform.is_empty():
		return
	var resolved := _resolve_export_directory_and_exe(path, features)
	var export_dir := String(resolved.get("export_dir", ""))
	var detected_exe := String(resolved.get("executable", ""))
	var file := FileAccess.open(export_dir.path_join(detected_exe), FileAccess.READ)
	if file != null and file.get_length() > 0:
		file.close()
		_dock.on_export(export_dir, detected_exe, platform)


static func _resolve_export_directory_and_exe(export_path: String, _features: PackedStringArray) -> Dictionary:
	var abs_path := ProjectSettings.globalize_path(export_path).simplify_path()
	var lower := abs_path.to_lower()

	# macOS .app bundle: export_path ends with .app (directory or zip)
	if lower.ends_with(".app"):
		var parent_dir := abs_path.get_base_dir()
		var app_name := abs_path.get_file()
		var macos_dir := abs_path.path_join("Contents/MacOS")
		var detected := ""
		if DirAccess.dir_exists_absolute(macos_dir):
			var da := DirAccess.open(macos_dir)
			if da != null:
				da.list_dir_begin()
				var f := da.get_next()
				while not f.is_empty():
					if not da.current_is_dir() and f != "." and f != "..":
						if not detected.is_empty():
							return {}
						detected = app_name + "/Contents/MacOS/" + f
					f = da.get_next()
				da.list_dir_end()
		return {"export_dir": parent_dir, "executable": detected}

	# Windows (.exe) or Linux (.x86_64) export: includes sibling .pck and C#/.NET data_* folders in parent_dir
	var dir_path := abs_path.get_base_dir()
	var exe_name := abs_path.get_file()
	var has_dotnet_data := false
	var dir_access := DirAccess.open(dir_path)
	if dir_access != null:
		dir_access.list_dir_begin()
		var item := dir_access.get_next()
		while not item.is_empty():
			if dir_access.current_is_dir() and item.begins_with("data_"):
				has_dotnet_data = true
				break
			item = dir_access.get_next()
		dir_access.list_dir_end()
	return {"export_dir": dir_path, "executable": exe_name, "has_dotnet_data": has_dotnet_data}