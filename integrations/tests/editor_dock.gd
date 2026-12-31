@tool
extends EditorPlugin


func _enter_tree() -> void:
	call_deferred("_inspect")


func _inspect() -> void:
	var docks := get_tree().root.find_children("*", "TingPublisherDock", true, false)
	assert(docks.size() == 1)
	var dock = docks[0]
	var locale = dock.Messages.language(TranslationServer.get_tool_locale())
	assert(dock._locale == locale and dock._api_client.locale == locale)
	assert(dock._upload_btn.text == dock.Messages.label("upload", locale))
	assert(dock.is_layout_rtl() == (locale == "ar"))
	print("GODOT_DOCK_OK ", locale)
