// Wild Frontier — Unity port: Player controller (FPS/TPS switch, mobile + PC input)
// Attach to Player. Requires CharacterController. Mirrors web prototype logic.
using UnityEngine;
public class PlayerController : MonoBehaviour {
  public float walkSpeed=4.2f, sprintSpeed=7f, jumpForce=7f, gravity=18f;
  public Transform camPivot; public bool isFPS=false;
  CharacterController cc; float vy; float yaw;
  void Awake(){ cc=GetComponent<CharacterController>(); }
  public void ToggleCamera(){ isFPS=!isFPS; camPivot.gameObject.SetActive(true); }
  void Update(){
    float h=Input.GetAxis("Horizontal"), v=Input.GetAxis("Vertical");
    float speed=(Input.GetKey(KeyCode.LeftShift)?sprintSpeed:walkSpeed);
    Vector3 move=(transform.forward*v+transform.right*h)*speed;
    if(cc.isGrounded){ vy=0; if(Input.GetButtonDown("Jump")) vy=jumpForce; }
    vy-=gravity*Time.deltaTime;
    move.y=vy; cc.Move(move*Time.deltaTime);
    if(Input.GetKeyDown(KeyCode.C)||Input.GetKeyDown(KeyCode.F)) ToggleCamera();
  }
}
