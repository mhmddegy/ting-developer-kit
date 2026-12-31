@tool
extends VBoxContainer
class_name TingPublisherDock

const Messages = preload("res://addons/ting_publisher/ting_i18n.gd")
const TARGETS = ["windows-x64","linux-x64","macos-arm64","macos-x64"]
var _platform: OptionButton
var _live: CheckBox
var _loading := true
var _locale := "en"
var _submitted_scope := ""
var _settings_path: String

func _text(key: String) -> String:
	return Messages.label(key, _locale)


var _api_client: TingApiClient

var _token_input: LineEdit
var _game_id_input: LineEdit
var _channel_option: OptionButton
var _export_dir_input: LineEdit
var _exe_input: LineEdit
var _workdir_input: LineEdit
var _release_name_input: LineEdit
var _version_major: SpinBox
var _version_minor: SpinBox
var _version_patch: SpinBox
var _notes_input: TextEdit
var _auto_upload_check: CheckBox
var _auto_bump_check: CheckBox
var _upload_btn: Button
var _cancel_btn: Button
var _progress_bar: ProgressBar
var _status_label: Label
var _log_output: TextEdit


func _ready() -> void:
	name = "Ting.gg"
	# The editor setting path changed in 4.8 and may hold "auto".
	_locale = Messages.language(TranslationServer.get_tool_locale())
	layout_direction = Control.LAYOUT_DIRECTION_RTL if _locale == "ar" else Control.LAYOUT_DIRECTION_LTR
	_settings_path = EditorInterface.get_editor_paths().get_config_dir().path_join("ting_" + ProjectSettings.globalize_path("res://").sha256_text() + ".cfg")
	_build_ui()
	_api_client = TingApiClient.new()
	_api_client.locale = _locale
	add_child(_api_client)
	_api_client.progress_changed.connect(_on_progress_changed)
	_api_client.log_message.connect(_on_log_message)
	_api_client.publish_finished.connect(_on_publish_finished)
	_load_settings()
	_loading = false
	_token_input.text = get_publisher_token()


func _build_ui() -> void:
	var scroll := ScrollContainer.new()
	scroll.size_flags_vertical = Control.SIZE_EXPAND_FILL
	scroll.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	add_child(scroll)

	var content := VBoxContainer.new()
	content.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	scroll.add_child(content)

	var title := Label.new()
	title.text = "Ting.gg Publisher v1"
	content.add_child(title)

	var secret_note := Label.new()
	secret_note.text = _text("help")
	secret_note.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	content.add_child(secret_note)

	_game_id_input = _add_line_edit(content, _text("game"), false)
	_game_id_input.text_changed.connect(func(_t: String) -> void: _scope_changed())

	var ch_label := Label.new()
	ch_label.text = _text("channel")
	content.add_child(ch_label)
	_channel_option = OptionButton.new()
	_channel_option.add_item("test", 0)
	_channel_option.add_item("stable", 1)
	_channel_option.item_selected.connect(func(_idx: int) -> void: _scope_changed())
	content.add_child(_channel_option)

	var target_label := Label.new()
	target_label.text = _text("target")
	content.add_child(target_label)
	_platform = OptionButton.new()
	for target in TARGETS:
		_platform.add_item(target)
		if target.begins_with("macos-"):
			_platform.set_item_disabled(_platform.item_count - 1, true)
			_platform.set_item_tooltip(_platform.item_count - 1, _text("macsoon"))
	_platform.item_selected.connect(func(_idx: int) -> void: _scope_changed())
	content.add_child(_platform)
	_token_input = _add_line_edit(content, _text("token"), true)
	_token_input.text_changed.connect(_on_token_changed)

	var dir_label := Label.new()
	dir_label.text = _text("dir")
	content.add_child(dir_label)
	var dir_row := HBoxContainer.new()
	content.add_child(dir_row)
	_export_dir_input = LineEdit.new()
	_export_dir_input.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	_export_dir_input.text_changed.connect(func(_t: String) -> void: _scope_changed())
	dir_row.add_child(_export_dir_input)
	var browse_btn := Button.new()
	browse_btn.text = _text("browse")
	browse_btn.pressed.connect(_on_browse_folder)
	dir_row.add_child(browse_btn)

	_exe_input = _add_line_edit(content, _text("exe"), false)
	_exe_input.text_changed.connect(func(_t: String) -> void: _save_non_secret_settings())

	_workdir_input = _add_line_edit(content, _text("work"), false)
	_workdir_input.text_changed.connect(func(_t: String) -> void: _save_non_secret_settings())

	_release_name_input = _add_line_edit(content, _text("name") + " ({version}, {channel})", false)
	_release_name_input.text_changed.connect(func(_t: String) -> void: _save_non_secret_settings())

	var ver_label := Label.new()
	ver_label.text = _text("version")
	content.add_child(ver_label)
	var ver_row := HFlowContainer.new()
	content.add_child(ver_row)
	_version_major = _make_spinbox()
	_version_minor = _make_spinbox()
	_version_patch = _make_spinbox()
	ver_row.add_child(_version_major)
	ver_row.add_child(_version_minor)
	ver_row.add_child(_version_patch)

	var notes_label := Label.new()
	notes_label.text = _text("notes")
	content.add_child(notes_label)
	_notes_input = TextEdit.new()
	_notes_input.custom_minimum_size = Vector2(0, 68)
	_notes_input.text_changed.connect(func() -> void: _save_non_secret_settings())
	content.add_child(_notes_input)

	_auto_upload_check = _add_check(content, "auto")
	_auto_upload_check.toggled.connect(func(_v: bool) -> void: _save_non_secret_settings())
	_live = _add_check(content, "live")
	_live.toggled.connect(func(_v: bool) -> void: _save_non_secret_settings())

	_auto_bump_check = _add_check(content, "bump")
	_auto_bump_check.toggled.connect(func(_v: bool) -> void: _save_non_secret_settings())

	var btn_row := VBoxContainer.new()
	content.add_child(btn_row)
	_upload_btn = Button.new()
	_upload_btn.text = _text("upload")
	_upload_btn.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	_upload_btn.pressed.connect(_confirm_upload)
	btn_row.add_child(_upload_btn)

	_cancel_btn = Button.new()
	_cancel_btn.text = _text("cancel")
	_cancel_btn.disabled = true
	_cancel_btn.pressed.connect(func() -> void: _api_client.cancel())
	btn_row.add_child(_cancel_btn)

	_progress_bar = ProgressBar.new()
	_progress_bar.min_value = 0.0
	_progress_bar.max_value = 100.0
	content.add_child(_progress_bar)

	_status_label = Label.new()
	_status_label.text = _text("idle")
	_status_label.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	content.add_child(_status_label)

	var log_label := Label.new()
	log_label.text = _text("log")
	content.add_child(log_label)
	_log_output = TextEdit.new()
	_log_output.editable = false
	_log_output.custom_minimum_size = Vector2(0, 140)
	content.add_child(_log_output)
	for control in content.get_children():
		if control is Label:
			control.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART


func _add_check(parent: Control, key: String) -> CheckBox:
	var row := HBoxContainer.new()
	parent.add_child(row)
	var check := CheckBox.new()
	check.tooltip_text = _text(key)
	row.add_child(check)
	var caption := Label.new()
	caption.text = check.tooltip_text
	caption.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	caption.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	caption.mouse_filter = Control.MOUSE_FILTER_STOP
	caption.gui_input.connect(func(event: InputEvent) -> void:
		if event is InputEventMouseButton and event.button_index == MOUSE_BUTTON_LEFT and event.pressed:
			check.button_pressed = not check.button_pressed)
	row.add_child(caption)
	return check


func _add_line_edit(parent: Control, label_text: String, secret: bool) -> LineEdit:
	var lbl := Label.new()
	lbl.text = label_text
	parent.add_child(lbl)
	var edit := LineEdit.new()
	edit.secret = secret
	parent.add_child(edit)
	return edit


func _make_spinbox() -> SpinBox:
	var sb := SpinBox.new()
	sb.min_value = 0
	sb.max_value = 9999
	sb.step = 1
	sb.rounded = true
	sb.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	sb.value_changed.connect(func(_v: float) -> void: _save_non_secret_settings())
	return sb


func _token_editor_setting_key() -> String:
	var project_root := ProjectSettings.globalize_path("res://") + "|https://ting.gg|" + _game_id_input.text.strip_edges().to_lower() + "|" + _channel_option.text + "|" + _platform.text
	var ctx := HashingContext.new()
	ctx.start(HashingContext.HASH_SHA256)
	ctx.update(project_root.to_utf8_buffer())
	return "ting_publisher/token_" + ctx.finish().hex_encode().substr(0, 16)


func get_publisher_token() -> String:
	var settings := EditorInterface.get_editor_settings()
	if settings == null:
		return ""
	var key := _token_editor_setting_key()
	if settings.has_setting(key):
		return String(settings.get_setting(key)).strip_edges()
	return ""


func set_publisher_token(token: String) -> void:
	var settings := EditorInterface.get_editor_settings()
	if settings == null:
		return
	var key := _token_editor_setting_key()
	settings.set_setting(key, token.strip_edges())


func _on_token_changed(new_text: String) -> void:
	_live.button_pressed = false
	_auto_upload_check.button_pressed = false
	_submitted_scope = ""
	set_publisher_token(new_text)
	_save_non_secret_settings()


func _scope_changed() -> void:
	_submitted_scope = ""
	_token_input.text = get_publisher_token()
	_live.button_pressed = false
	_auto_upload_check.button_pressed = false
	_save_non_secret_settings()


func _load_settings() -> void:

	var cfg := ConfigFile.new()
	if cfg.load(_settings_path) == OK:
		_game_id_input.text = String(cfg.get_value("ting", "game_id", ""))
		var ch := String(cfg.get_value("ting", "channel", "test"))
		_channel_option.select(1 if ch == "stable" else 0)
		_platform.select(maxi(0, TARGETS.find(cfg.get_value("ting","platform","windows-x64"))))
		_live.button_pressed = bool(cfg.get_value("ting","stable_auto",false))
		_export_dir_input.text = String(cfg.get_value("ting", "export_dir", ""))
		_exe_input.text = String(cfg.get_value("ting", "executable", ""))
		_workdir_input.text = String(cfg.get_value("ting", "working_directory", "."))
		_release_name_input.text = String(cfg.get_value("ting", "release_name_template", "v{version}"))
		_version_major.value = int(cfg.get_value("ting", "version_major", 0))
		_version_minor.value = int(cfg.get_value("ting", "version_minor", 1))
		_version_patch.value = int(cfg.get_value("ting", "version_patch", 0))
		_notes_input.text = String(cfg.get_value("ting", "release_notes", ""))
		_auto_upload_check.button_pressed = bool(cfg.get_value("ting", "auto_upload_on_export", false))
		_auto_bump_check.button_pressed = bool(cfg.get_value("ting", "auto_increment_patch", true))
	else:
		_workdir_input.text = "."
		_release_name_input.text = "v{version}"
		_version_minor.value = 1
		_auto_bump_check.button_pressed = true


func _save_non_secret_settings() -> void:
	if _loading:
		return
	var cfg := ConfigFile.new()
	cfg.set_value("ting", "game_id", _game_id_input.text.strip_edges())
	cfg.set_value("ting", "channel", "stable" if _channel_option.selected == 1 else "test")
	cfg.set_value("ting", "export_dir", _export_dir_input.text.strip_edges())
	cfg.set_value("ting", "executable", _exe_input.text.strip_edges())
	cfg.set_value("ting", "working_directory", _workdir_input.text.strip_edges())
	cfg.set_value("ting", "release_name_template", _release_name_input.text)
	cfg.set_value("ting", "version_major", int(_version_major.value))
	cfg.set_value("ting", "version_minor", int(_version_minor.value))
	cfg.set_value("ting", "version_patch", int(_version_patch.value))
	cfg.set_value("ting", "release_notes", _notes_input.text)
	cfg.set_value("ting", "auto_upload_on_export", _auto_upload_check.button_pressed)
	cfg.set_value("ting", "auto_increment_patch", _auto_bump_check.button_pressed)
	cfg.set_value("ting","platform",_platform.text)
	cfg.set_value("ting","stable_auto",_live.button_pressed)
	cfg.save(_settings_path)


func on_export(export_dir: String, detected_exe: String, platform: String) -> void:
	if not _auto_upload_check.button_pressed or _api_client.is_running():
		return
	if _channel_option.selected == 1 and not _live.button_pressed:
		return
	if ProjectSettings.globalize_path(_export_dir_input.text).simplify_path().trim_suffix("/") != export_dir or _platform.text != platform or not TingApiClient._fits(platform, detected_exe):
		_on_log_message(_text("files"))
		return
	if not _exe_input.text.is_empty() and _exe_input.text != detected_exe:
		_on_log_message(_text("files"))
		return
	trigger_upload(export_dir, detected_exe)


func _confirm_upload() -> void:
	if _platform.text.begins_with("macos-"):
		_on_log_message(_text("macsoon"))
		return
	if _api_client.is_running():
		return
	var dialog := ConfirmationDialog.new()
	dialog.title = _text("confirm")
	dialog.dialog_text = "%s · %s · %s\n%s\n%s" % [
		_game_id_input.text, _channel_option.text, _platform.text,
		_export_dir_input.text, _exe_input.text]
	if _channel_option.selected == 1:
		dialog.dialog_text += "\n" + _text("stable")
	dialog.confirmed.connect(func() -> void: trigger_upload(""))
	dialog.visibility_changed.connect(func() -> void:
		if not dialog.visible:
			dialog.queue_free())
	add_child(dialog)
	dialog.popup_centered()


func _submission_scope() -> String:
	return JSON.stringify([_token_editor_setting_key(), _export_dir_input.text, _exe_input.text,
		_workdir_input.text, _release_name_input.text, _notes_input.text, _version_major.value,
		_version_minor.value, _version_patch.value, _auto_bump_check.button_pressed]).sha256_text()


func trigger_upload(override_dir: String, override_exe: String = "") -> void:
	if _api_client.is_running():
		return
	var version_str := "%d.%d.%d" % [int(_version_major.value), int(_version_minor.value), int(_version_patch.value)]
	_submitted_scope = _submission_scope()
	var channel := "stable" if _channel_option.selected == 1 else "test"
	var tpl := _release_name_input.text.strip_edges()
	if tpl.is_empty():
		tpl = "v{version}"
	var release_name := tpl.replace("{version}", version_str).replace("{channel}", channel)

	_log_output.text = ""
	_progress_bar.value = 0.0
	_upload_btn.disabled = true
	_cancel_btn.disabled = false

	_api_client.publish_build({
		"api_origin": "https://ting.gg",
		"platform": _platform.text,
		"token": get_publisher_token(),
		"game_id": _game_id_input.text,
		"channel": channel,
		"build_dir": override_dir if not override_dir.is_empty() else _export_dir_input.text,
		"executable": override_exe if not override_exe.is_empty() else _exe_input.text,
		"working_directory": _workdir_input.text,
		"release_name": release_name,
		"release_notes": _notes_input.text,
	})


func _on_browse_folder() -> void:
	var dlg := EditorFileDialog.new()
	dlg.file_mode = EditorFileDialog.FILE_MODE_OPEN_DIR
	dlg.access = EditorFileDialog.ACCESS_FILESYSTEM
	dlg.dir_selected.connect(func(dir_path: String) -> void:
		_export_dir_input.text = dir_path
		_scope_changed()
		dlg.queue_free()
	)
	dlg.canceled.connect(func() -> void: dlg.queue_free())
	add_child(dlg)
	dlg.popup_centered_ratio(0.6)


func _on_progress_changed(stage: String, detail: String, fraction: float) -> void:
	_progress_bar.value = clampf(fraction * 100.0, 0.0, 100.0)
	_status_label.text = "%s: %s" % [stage, detail]


func _on_log_message(message: String) -> void:
	_log_output.text = (_log_output.text + message + "\n").right(4096)
	_log_output.scroll_vertical = _log_output.get_line_count()


func _on_publish_finished(success: bool, release_id: String, error_message: String) -> void:
	_upload_btn.disabled = false
	_cancel_btn.disabled = true
	var same_submission := _submitted_scope == _submission_scope()
	_submitted_scope = ""
	if success:
		_status_label.text = _text("done") + " " + release_id
		if same_submission and _auto_bump_check.button_pressed:
			_version_patch.value += 1
	else:
		_status_label.text = error_message
