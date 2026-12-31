extends SceneTree

const Api = preload("res://addons/ting_publisher/ting_api.gd")
var successes := 0
var cancelled := 0

func _init():
	call_deferred("exercise")

func exercise():
	var client := Api.new()
	root.add_child(client)
	client.publish_finished.connect(func(ok, receipt, detail):
		if ok and receipt == "33333333-3333-4333-8333-333333333333":
			successes += 1
		else:
			cancelled += 1
			print("Stopped: ", detail))
	var params := {"api_origin": OS.get_environment("TEST_ORIGIN"), "allow_loopback": true,
		"token": "ting_pub_" + "x".repeat(43), "game_id": "11111111-1111-4111-8111-111111111111", "channel": "test"}
	var cases = JSON.parse_string(FileAccess.get_file_as_string("res://cases.json"))
	for test in cases:
		params.merge({"platform": test.platform, "build_dir": test.folder, "executable": test.exe,
			"release_name": test.name, "release_notes": test.name + " 🚀"}, true)
		if successes == 0:
			params.release_name = "hold"
			client.publish_build(params)
			await create_timer(0.5).timeout
			assert(client.is_running() and client._active_request != null)
			client.cancel()
			await create_timer(0.5).timeout
			assert(not client.is_running() and cancelled == 1)
			params.release_name = test.name
		await client.publish_build(params)
		if cancelled != 1:
			quit(1)
			return
	assert(successes == cases.size())
	client.queue_free()
	print("PROTOCOL_OK")
	quit()
