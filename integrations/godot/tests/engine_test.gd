extends SceneTree

const Api = preload("res://addons/ting_publisher/ting_api.gd")
const Messages = preload("res://addons/ting_publisher/ting_i18n.gd")

class Transfer extends Api:
	var parts := 0
	var reads := 0
	var blocked := false
	var refreshed := false

	func _api_json(_origin:String, _token:String, method:int, _path:String, body, _retry:bool) -> Dictionary:
		if method == HTTPClient.METHOD_GET:
			reads += 1
			refreshed = true
			var fences := []
			if parts == 4 and not blocked:
				for i in 4:
					fences.append({"partNumber":i+1})
				blocked = true
			return {"ok":true,"data":{"state":"measured" if parts == 5 else "open","partBytes":CHUNK_SIZE_BYTES,"partCount":5,"maxActiveGrants":4,"activeGrantFences":fences}}
		if body.has("bytes"):
			return {"ok":true,"data":{"id":"11111111-1111-4111-8111-111111111111"}}
		if body.get("action") == "grant" and refreshed and (parts < 4 or blocked):
			refreshed = false
			return {"ok":true,"data":{"status":"issued","partNumber":parts+1,"url":"https://example.invalid/fixture","expectedBytes":1 if parts == 4 else CHUNK_SIZE_BYTES}}
		return {"ok":false}

	func _put_r2_part(_url: String, _data: PackedByteArray) -> Dictionary:
		parts += 1
		return {"ok":true}


func _init() -> void:
	call_deferred("exercise")


func exercise() -> void:
	for lang in Messages.LOCALES:
		for key in Messages.LABELS:
			assert(not Messages.label(key,lang).is_empty())
	assert(not Api.validate_origin("https://example.invalid",false).ok)
	assert(Api.validate_origin("https://ting.gg",false).ok)
	assert(Api.validate_origin("http://127.0.0.1:9999",true).ok)
	assert(Api._fits("linux-x64","Game"))
	assert(Api._fits("linux-x64","Game.sh"))
	assert(not Api._fits("windows-x64","Game"))
	assert(Api.normalize_release_name("🚀".repeat(61)).to_utf16_buffer().size() == 244)
	for segment in ["更新", "AUX.txt", ".ting-unpack-incomplete", "x.", "NUL"]:
		assert(not Api._safe_segment(segment))
	for segment in [".env", ".Env.local", ".git", ".svn", ".hg", ".npmrc", ".pypirc", ".netrc", ".ssh", ".aws", "a.pfx", "id_ed25519", "id_rsa", "a.KEY", "b.p12"]:
		assert(Api._private_entry(segment))
	assert(not Api._private_entry(".envmap"))

	var client := Transfer.new()
	assert(Api.normalize_release_name("\ufeff名\u3000") == "名")
	var folder := ProjectSettings.globalize_path("user://inventory-" + str(Time.get_ticks_usec()))
	assert(DirAccess.make_dir_absolute(folder) == OK)
	var binary := folder.path_join("Game.exe")
	var handle := FileAccess.open(binary, FileAccess.WRITE)
	handle.store_8(1)
	handle.close()
	assert(Api.scan_build_folder(folder, "", ".").ok)
	handle = FileAccess.open(binary, FileAccess.WRITE)
	handle.store_string("#!/bin/sh\n")
	handle.close()
	assert(Api._architecture(binary, "linux-x64"))
	assert(not Api._architecture(binary, "windows-x64"))
	handle = FileAccess.open(binary, FileAccess.WRITE)
	handle.store_string("#!bad\n")
	handle.close()
	assert(not Api._architecture(binary, "linux-x64"))
	var nested := folder.path_join("nested")
	assert(DirAccess.make_dir_absolute(nested) == OK)
	handle = FileAccess.open(nested.path_join("sign.KEY"), FileAccess.WRITE)
	handle.close()
	assert(Api.scan_build_folder(folder, "", ".").get("error") == "private_files")
	DirAccess.remove_absolute(nested.path_join("sign.KEY"))
	DirAccess.remove_absolute(nested)
	var invalid := folder.path_join("更新.dat")
	handle = FileAccess.open(invalid, FileAccess.WRITE)
	handle.close()
	assert(not Api.scan_build_folder(folder, "", ".").ok)
	DirAccess.remove_absolute(invalid)
	DirAccess.remove_absolute(binary)
	DirAccess.remove_absolute(folder)
	root.add_child(client)
	var path := ProjectSettings.globalize_path("user://fixture-" + str(Time.get_ticks_usec()))
	var file := FileAccess.open(path,FileAccess.WRITE)
	var block := PackedByteArray()
	block.resize(Api.CHUNK_SIZE_BYTES)
	for i in 4:
		file.store_buffer(block)
	file.store_8(42)
	file.close()
	var sha := FileAccess.get_sha256(path)
	var outcome := await client._stage_and_measure_upload("","",false,"","test","",path,"fixture",4*Api.CHUNK_SIZE_BYTES+1,sha,0,1)
	DirAccess.remove_absolute(path)
	assert(outcome.ok and client.parts == 5 and client.reads >= 7 and client.blocked)
	client.free()
	print("GODOT_CONTRACT_OK")
	quit()
