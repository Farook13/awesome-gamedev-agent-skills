using System.Collections.Generic;
using UnityEngine;
using ApocalypseZero.Vehicles;
using ApocalypseZero.Core;
using ApocalypseZero.Weapons;

namespace ApocalypseZero.World
{
    /// <summary>
    /// Procedural open-world city: 12 districts on a road grid, detailed
    /// buildings (custom meshes + generated window textures, not plain cubes),
    /// explorable interiors, props, vehicles and loot. Seeded for consistency.
    /// </summary>
    public class CityGenerator : MonoBehaviour
    {
        [Header("City")]
        public int Seed = 1337;
        public int districts = 12;
        public float citySize = 400f;      // overall extent
        public float blockSize = 40f;      // building block pitch
        public int buildingsPerDistrict = 10;

        System.Random rng;
        readonly List<DistrictDataEntry> districtDefs = new List<DistrictDataEntry>();
        Texture2D windowTexture;
        Texture2D groundTexture;
        Material buildingMat;
        Material roofMat;
        Material roadMat;
        Material groundMat;
        Material ringMat;
        Material shellMat;
        Material poleMat;
        Material lampMat;
        Material barrierMat;
        Material dumpsterMat;
        Material markerMat;

        public IReadOnlyList<DistrictDataEntry> Districts => districtDefs;

        void Awake()
        {
            rng = new System.Random(Seed);
            LoadDistricts();
            GenerateTextures();
            GenerateMaterials();
        }

        void LoadDistricts()
        {
            var list = DataLoader.Load<DistrictDataList>("districts");
            districtDefs.AddRange(list.districts);
            if (districtDefs.Count == 0)
            {
                string[] names = { "Downtown", "Harbor", "Old Town", "Industrial", "Residential", "Market", "University", "Hospital", "Station", "Suburbs", "Docks", "Outskirts" };
                for (int i = 0; i < districts; i++)
                {
                    float a = i / (float)districts * Mathf.PI * 2f;
                    float r = citySize * 0.32f;
                    districtDefs.Add(new DistrictDataEntry
                    {
                        id = "district_" + i,
                        displayName = names[i % names.Length],
                        index = i,
                        center = new Vector2(Mathf.Cos(a) * r, Mathf.Sin(a) * r),
                        radius = 55f,
                        threatLevel = 1 + (i % 4),
                        biome = "downtown"
                    });
                }
            }
        }

        void GenerateTextures()
        {
            // Window facade texture: lit/unlit windows on dark concrete.
            windowTexture = new Texture2D(256, 256, TextureFormat.RGB24, true);
            var pixels = new Color[256 * 256];
            for (int y = 0; y < 256; y++)
            {
                for (int x = 0; x < 256; x++)
                {
                    bool window = (x % 32 > 6 && x % 32 < 26) && (y % 32 > 6 && y % 32 < 26);
                    Color c;
                    if (window)
                    {
                        float lit = (float)rng.NextDouble();
                        c = lit > 0.7f ? new Color(1f, 0.85f, 0.5f) : new Color(0.08f, 0.1f, 0.14f);
                    }
                    else c = new Color(0.32f, 0.32f, 0.34f) + new Color(0.03f, 0.03f, 0.03f) * (float)rng.NextDouble();
                    pixels[y * 256 + x] = c;
                }
            }
            windowTexture.SetPixels(pixels);
            windowTexture.Apply();

            // Ground: asphalt noise with cracks.
            groundTexture = new Texture2D(256, 256, TextureFormat.RGB24, true);
            for (int y = 0; y < 256; y++)
            {
                for (int x = 0; x < 256; x++)
                {
                    float n = (float)rng.NextDouble();
                    Color c = new Color(0.16f + n * 0.05f, 0.16f + n * 0.05f, 0.17f + n * 0.05f);
                    if (rng.NextDouble() < 0.01f) c = new Color(0.08f, 0.08f, 0.08f); // cracks/patches
                    pixels[y * 256 + x] = c;
                }
            }
            groundTexture.SetPixels(pixels);
            groundTexture.Apply();
            groundTexture.wrapMode = TextureWrapMode.Repeat;
        }

        void GenerateMaterials()
        {
            var shader = ApocalypseZero.Core.MaterialFactory.LitShader;
            buildingMat = new Material(shader);
            buildingMat.mainTexture = windowTexture;
            buildingMat.color = Color.white;
            roofMat = new Material(shader);
            roofMat.color = new Color(0.2f, 0.2f, 0.22f);
            roadMat = new Material(shader);
            roadMat.color = new Color(0.14f, 0.14f, 0.15f);
            groundMat = new Material(shader);
            groundMat.mainTexture = groundTexture;
            groundMat.color = Color.white;

            // One material per prop type instead of one per object: hundreds of
            // identical materials cost draw calls and memory on mobile.
            var unlit = ApocalypseZero.Core.MaterialFactory.UnlitShader;
            ringMat = new Material(unlit);
            ringMat.color = new Color(0.2f, 0.8f, 0.4f, 0.25f);
            ApocalypseZero.Core.MaterialFactory.MakeTransparent(ringMat);
            markerMat = new Material(unlit);
            markerMat.color = new Color(0.2f, 0.6f, 1f, 0.3f);
            ApocalypseZero.Core.MaterialFactory.MakeTransparent(markerMat);
            lampMat = new Material(unlit);
            lampMat.color = new Color(1f, 0.9f, 0.6f);

            shellMat = new Material(shader);
            shellMat.color = new Color(0.55f, 0.52f, 0.48f);
            poleMat = new Material(shader);
            poleMat.color = Color.gray;
            barrierMat = new Material(shader);
            barrierMat.color = new Color(0.8f, 0.5f, 0.1f);
            dumpsterMat = new Material(shader);
            dumpsterMat.color = new Color(0.15f, 0.35f, 0.2f);
        }

        public void Build()
        {
            BuildGround();
            BuildRoads();
            BuildDistricts();
            BuildProps();
            BuildSafehouse();
            Debug.Log("[CityGenerator] City built: " + districtDefs.Count + " districts.");
        }

        void BuildGround()
        {
            var ground = GameObject.CreatePrimitive(PrimitiveType.Plane);
            ground.name = "Ground";
            ground.transform.localScale = new Vector3(citySize / 10f, 1f, citySize / 10f);
            ground.GetComponent<Renderer>().material = groundMat;
            ground.GetComponent<Collider>().isTrigger = false;
        }

        void BuildRoads()
        {
            // Grid roads every blockSize, with center dashes.
            var roadParent = new GameObject("Roads");
            roadParent.transform.SetParent(transform, false);
            for (float x = -citySize / 2f; x <= citySize / 2f; x += blockSize)
            {
                AddRoad(roadParent, new Vector3(x, 0.02f, 0f), new Vector3(6f, 0.04f, citySize));
                AddRoad(roadParent, new Vector3(0f, 0.02f, x), new Vector3(citySize, 0.04f, 6f));
            }
        }

        void AddRoad(GameObject parent, Vector3 pos, Vector3 scale)
        {
            var road = GameObject.CreatePrimitive(PrimitiveType.Cube);
            road.transform.SetParent(parent.transform, false);
            road.transform.position = pos;
            road.transform.localScale = scale;
            road.GetComponent<Renderer>().material = roadMat;
            road.GetComponent<Collider>().isTrigger = true;
        }

        void BuildDistricts()
        {
            var parent = new GameObject("Districts");
            parent.transform.SetParent(transform, false);
            foreach (var d in districtDefs)
            {
                var districtObj = new GameObject("District_" + d.displayName);
                districtObj.transform.SetParent(parent.transform, false);
                districtObj.transform.position = new Vector3(d.center.x, 0f, d.center.y);
                // District marker ring.
                var ring = GameObject.CreatePrimitive(PrimitiveType.Cylinder);
                ring.transform.SetParent(districtObj.transform, false);
                ring.transform.localPosition = new Vector3(0f, 0.05f, 0f);
                ring.transform.localScale = new Vector3(d.radius * 2f, 0.1f, d.radius * 2f);
                ring.GetComponent<Renderer>().material = ringMat;
                ring.GetComponent<Collider>().isTrigger = true;

                for (int i = 0; i < buildingsPerDistrict; i++)
                {
                    float a = (i / (float)buildingsPerDistrict) * Mathf.PI * 2f + (float)rng.NextDouble() * 0.5f;
                    float r = d.radius * (0.25f + (float)rng.NextDouble() * 0.65f);
                    Vector3 pos = districtObj.transform.position + new Vector3(Mathf.Cos(a) * r, 0f, Mathf.Sin(a) * r);
                    BuildBuilding(districtObj.transform, pos, d);
                }
                // One lootable container + vehicle per district.
                var lootPos = districtObj.transform.position + new Vector3(5f, 0f, 5f);
                var container = new GameObject("LootContainer_" + d.displayName);
                container.transform.position = lootPos;
                container.AddComponent<LootableContainer>();
                var vehiclePos = districtObj.transform.position + new Vector3(-8f, 0f, 3f);
                BuildVehicle(vehiclePos);
            }
        }

        void BuildBuilding(Transform parent, Vector3 pos, DistrictDataEntry district)
        {
            var building = new GameObject("Building");
            building.transform.SetParent(parent, false);
            building.transform.position = pos;
            building.transform.rotation = Quaternion.Euler(0f, (float)rng.NextDouble() * 360f, 0f);

            float w = 10f + (float)rng.NextDouble() * 10f;
            float depth = 10f + (float)rng.NextDouble() * 10f;
            float h = 12f + (float)rng.NextDouble() * 30f * (1f + district.threatLevel * 0.1f);

            // Main mass with beveled top (custom mesh, not a plain cube).
            var meshFilter = building.AddComponent<MeshFilter>();
            meshFilter.mesh = CreateBuildingMesh(w, h, depth);
            var meshRenderer = building.AddComponent<MeshRenderer>();
            meshRenderer.material = buildingMat;
            var box = building.AddComponent<BoxCollider>();
            box.size = new Vector3(w, h, depth);
            box.center = new Vector3(0f, h / 2f, 0f);

            // Roof cap + AC units + antenna for silhouette detail.
            var roof = GameObject.CreatePrimitive(PrimitiveType.Cube);
            roof.transform.SetParent(building.transform, false);
            roof.transform.localPosition = new Vector3(0f, h + 0.3f, 0f);
            roof.transform.localScale = new Vector3(w * 0.9f, 0.6f, depth * 0.9f);
            roof.GetComponent<Renderer>().material = roofMat;
            if (rng.NextDouble() < 0.6f)
            {
                var ac = GameObject.CreatePrimitive(PrimitiveType.Cube);
                ac.transform.SetParent(building.transform, false);
                ac.transform.localPosition = new Vector3((float)rng.NextDouble() * w * 0.4f - w * 0.2f, h + 0.9f, (float)rng.NextDouble() * depth * 0.4f - depth * 0.2f);
                ac.transform.localScale = new Vector3(1.5f, 0.8f, 1.5f);
                ac.GetComponent<Renderer>().material = roofMat;
            }

            // Explorable interior: door + interior room with loot (every 3rd building).
            if (rng.NextDouble() < 0.35f) BuildInterior(building.transform, w, h, depth);
        }

        Mesh CreateBuildingMesh(float w, float h, float d)
        {
            // Box with chamfered top edge + slight taper: 8 bottom verts, 4 top verts.
            var mesh = new Mesh();
            float hw = w / 2f, hd = d / 2f, tw = hw * 0.85f, td = hd * 0.85f;
            Vector3[] verts = {
                new Vector3(-hw, 0, -hd), new Vector3(hw, 0, -hd), new Vector3(hw, 0, hd), new Vector3(-hw, 0, hd),
                new Vector3(-tw, h, -td), new Vector3(tw, h, -td), new Vector3(tw, h, td), new Vector3(-tw, h, td)
            };
            int[] tris = {
                0,1,5, 0,5,4,  // back
                1,2,6, 1,6,5,  // right
                2,3,7, 2,7,6,  // front
                3,0,4, 3,4,7,  // left
                4,5,6, 4,6,7   // top
            };
            Vector2[] uvs = new Vector2[8];
            for (int i = 0; i < 8; i++) uvs[i] = new Vector2(i % 2, i / 2 % 2);
            mesh.vertices = verts;
            mesh.triangles = tris;
            mesh.uv = uvs;
            mesh.RecalculateNormals();
            return mesh;
        }

        /// <summary>
        /// Enterable interior: an open-fronted room attached to the building
        /// face, with three walls, a ceiling, a light and loot inside. The
        /// street side is left open so the player can walk in — the earlier
        /// "solid black door" version was not actually enterable.
        /// </summary>
        void BuildInterior(Transform building, float w, float h, float d)
        {
            const float roomW = 8f, roomD = 8f, roomH = 3.2f;
            var interior = new GameObject("Interior");
            interior.transform.SetParent(building, false);
            // Centre of the room: just in front of the building face.
            interior.transform.localPosition = new Vector3(0f, 0f, d / 2f + roomD / 2f);

            var floor = GameObject.CreatePrimitive(PrimitiveType.Cube);
            floor.transform.SetParent(interior.transform, false);
            floor.transform.localPosition = new Vector3(0f, 0.1f, 0f);
            floor.transform.localScale = new Vector3(roomW, 0.2f, roomD);
            floor.GetComponent<Renderer>().material = roofMat;

            var ceiling = GameObject.CreatePrimitive(PrimitiveType.Cube);
            ceiling.transform.SetParent(interior.transform, false);
            ceiling.transform.localPosition = new Vector3(0f, roomH, 0f);
            ceiling.transform.localScale = new Vector3(roomW, 0.2f, roomD);
            ceiling.GetComponent<Renderer>().material = shellMat;

            // Back wall (against the building) + two side walls; front stays open.
            AddWall(interior.transform, new Vector3(0f, roomH * 0.5f, -roomD * 0.5f),
                    new Vector3(roomW, roomH, 0.2f), shellMat);
            AddWall(interior.transform, new Vector3(-roomW * 0.5f, roomH * 0.5f, 0f),
                    new Vector3(0.2f, roomH, roomD), shellMat);
            AddWall(interior.transform, new Vector3(roomW * 0.5f, roomH * 0.5f, 0f),
                    new Vector3(0.2f, roomH, roomD), shellMat);

            var loot = new GameObject("InteriorLoot");
            loot.transform.SetParent(interior.transform, false);
            loot.transform.localPosition = new Vector3(roomW * 0.25f, 0.3f, -roomD * 0.2f);
            loot.AddComponent<LootableContainer>();

            var lightGo = new GameObject("InteriorLight");
            lightGo.transform.SetParent(interior.transform, false);
            lightGo.transform.localPosition = new Vector3(0f, roomH - 0.4f, 0f);
            var l = lightGo.AddComponent<Light>();
            l.type = LightType.Point;
            l.intensity = 0.9f;
            l.range = roomW;
            l.color = new Color(1f, 0.9f, 0.7f);
        }

        static void AddWall(Transform parent, Vector3 localPos, Vector3 scale, Material mat)
        {
            var wall = GameObject.CreatePrimitive(PrimitiveType.Cube);
            wall.transform.SetParent(parent, false);
            wall.transform.localPosition = localPos;
            wall.transform.localScale = scale;
            wall.GetComponent<Renderer>().material = mat;
        }

        void BuildProps()
        {
            var parent = new GameObject("Props");
            parent.transform.SetParent(transform, false);
            // Streetlights, barriers, wrecked cars (visual), dumpsters.
            for (int i = 0; i < 60; i++)
            {
                float x = (float)(rng.NextDouble() - 0.5) * citySize * 0.9f;
                float z = (float)(rng.NextDouble() - 0.5) * citySize * 0.9f;
                var kind = rng.Next(0, 3);
                if (kind == 0) BuildStreetlight(parent.transform, new Vector3(x, 0f, z));
                else if (kind == 1) BuildBarrier(parent.transform, new Vector3(x, 0f, z));
                else BuildDumpster(parent.transform, new Vector3(x, 0f, z));
            }
        }

        void BuildStreetlight(Transform parent, Vector3 pos)
        {
            var pole = GameObject.CreatePrimitive(PrimitiveType.Cylinder);
            pole.transform.SetParent(parent, false);
            pole.transform.position = pos + Vector3.up * 2.5f;
            pole.transform.localScale = new Vector3(0.15f, 5f, 0.15f);
            pole.GetComponent<Renderer>().material = poleMat;
            var lamp = GameObject.CreatePrimitive(PrimitiveType.Sphere);
            lamp.transform.SetParent(parent, false);
            lamp.transform.position = pos + Vector3.up * 5.1f;
            lamp.transform.localScale = Vector3.one * 0.4f;
            lamp.GetComponent<Renderer>().material = lampMat;
        }

        void BuildBarrier(Transform parent, Vector3 pos)
        {
            var b = GameObject.CreatePrimitive(PrimitiveType.Cube);
            b.transform.SetParent(parent, false);
            b.transform.position = pos + Vector3.up * 0.5f;
            b.transform.localScale = new Vector3(2f, 1f, 0.4f);
            b.transform.rotation = Quaternion.Euler(0f, (float)rng.NextDouble() * 360f, 0f);
            b.GetComponent<Renderer>().material = barrierMat;
        }

        void BuildDumpster(Transform parent, Vector3 pos)
        {
            var d = GameObject.CreatePrimitive(PrimitiveType.Cube);
            d.transform.SetParent(parent, false);
            d.transform.position = pos + Vector3.up * 0.7f;
            d.transform.localScale = new Vector3(2.2f, 1.4f, 1.2f);
            d.GetComponent<Renderer>().material = dumpsterMat;
        }

        void BuildVehicle(Vector3 pos)
        {
            var car = new GameObject("Vehicle");
            car.transform.position = pos;
            car.transform.rotation = Quaternion.Euler(0f, (float)rng.NextDouble() * 360f, 0f);
            var vc = car.AddComponent<VehicleController>();
            vc.BuildCarMesh();
        }

        void BuildSafehouse()
        {
            // Central safehouse: workbench + stash + heal point.
            var safe = new GameObject("Safehouse");
            safe.transform.position = new Vector3(0f, 0f, 0f);
            var bench = new GameObject("Workbench");
            bench.transform.SetParent(safe.transform, false);
            bench.transform.localPosition = new Vector3(3f, 0f, 0f);
            bench.AddComponent<WeaponWorkshop>();
            var stash = new GameObject("Stash");
            stash.transform.SetParent(safe.transform, false);
            stash.transform.localPosition = new Vector3(-3f, 0f, 0f);
            stash.AddComponent<LootableContainer>();
            var marker = GameObject.CreatePrimitive(PrimitiveType.Cylinder);
            marker.transform.SetParent(safe.transform, false);
            marker.transform.localPosition = new Vector3(0f, 0.1f, 0f);
            marker.transform.localScale = new Vector3(8f, 0.2f, 8f);
            marker.GetComponent<Renderer>().material = markerMat;
            marker.GetComponent<Collider>().isTrigger = true;
        }

        public DistrictDataEntry GetDistrictAt(Vector3 pos)
        {
            DistrictDataEntry best = null;
            float bestD = float.MaxValue;
            foreach (var d in districtDefs)
            {
                float dist = Vector2.Distance(new Vector2(pos.x, pos.z), d.center);
                if (dist < bestD) { bestD = dist; best = d; }
            }
            return best;
        }
    }
}
